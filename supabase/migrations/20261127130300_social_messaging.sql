-- =====================================================================
-- The Scout V2 · 0005 · Posts, likes, comments, feed, direct messages
-- =====================================================================
-- posts       authored by an actor (person, or an org via permission).
--             kind 'activity' = automatic match-result post (SOC-11).
-- feed()      chronological: you + who you follow + results of teams
--             whose org you follow. Following nobody = everything.
-- messaging   direct conversations with Realtime. Under-18s only receive
--             new conversations from people they follow (D-11).
-- Text only for now (no media).
-- =====================================================================

create type v2.post_kind as enum ('post', 'activity');

create table v2.posts (
  id               uuid primary key default gen_random_uuid(),
  author_actor_id  uuid not null references v2.actors (id) on delete cascade,
  posted_by        uuid references v2.profiles (id) on delete set null default auth.uid(),
  kind             v2.post_kind not null default 'post',
  body             text not null check (char_length(btrim(body)) between 1 and 2000),
  match_id         uuid references v2.matches (id) on delete cascade,
  created_at       timestamptz not null default now(),
  edited_at        timestamptz
);
create index posts_author_idx on v2.posts (author_actor_id, created_at desc);
create index posts_created_idx on v2.posts (created_at desc, id desc);
create unique index posts_one_activity_per_match on v2.posts (match_id) where kind = 'activity';

create table v2.post_likes (
  post_id     uuid not null references v2.posts (id) on delete cascade,
  profile_id  uuid not null references v2.profiles (id) on delete cascade default auth.uid(),
  created_at  timestamptz not null default now(),
  primary key (post_id, profile_id)
);
create index post_likes_profile_idx on v2.post_likes (profile_id);

create table v2.post_comments (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references v2.posts (id) on delete cascade,
  profile_id  uuid not null references v2.profiles (id) on delete cascade default auth.uid(),
  body        text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index post_comments_post_idx on v2.post_comments (post_id, created_at);

create or replace function private.stamp_post_edit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.body is distinct from old.body then new.edited_at := now(); end if;
  return new;
end;
$$;
revoke execute on function private.stamp_post_edit() from public, anon, authenticated;
create trigger posts_stamp_edit before update on v2.posts for each row execute function private.stamp_post_edit();

-- Can the caller act as this actor (themselves, or an org they may post for)?
create or replace function private.can_post_as(p_actor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_actor = private.my_actor_id()
      or exists (
        select 1 from v2.organizations o
        where o.actor_id = p_actor and private.has_org_permission(o.id, 'content.post_as_org')
      );
$$;
revoke execute on function private.can_post_as(uuid) from public, anon, authenticated;
grant execute on function private.can_post_as(uuid) to authenticated;

-- Full-time result → one activity post, authored by the home team's org.
create or replace function private.post_match_result()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  home_name text; away_name text; author uuid; comp text;
begin
  if new.status = 'finished' and old.status is distinct from 'finished' then
    select t.name, o.actor_id into home_name, author
      from v2.teams t join v2.organizations o on o.id = t.org_id where t.id = new.home_team_id;
    select t.name into away_name from v2.teams t where t.id = new.away_team_id;
    select c.name || ' ' || e.season_label into comp
      from v2.competition_editions e join v2.competitions c on c.id = e.competition_id where e.id = new.edition_id;
    insert into v2.posts (author_actor_id, posted_by, kind, body, match_id)
    values (author, null, 'activity',
            format('Full time: %s %s–%s %s%s', home_name, new.home_score, new.away_score, away_name,
                   coalesce(' · ' || comp, '')),
            new.id)
    on conflict (match_id) where kind = 'activity' do nothing;
  end if;
  return null;
end;
$$;
revoke execute on function private.post_match_result() from public, anon, authenticated;
create trigger matches_post_result after update of status on v2.matches
  for each row execute function private.post_match_result();

-- ---------------------------------------------------------------------
-- Feed (one query: posts + author + counts + whether I liked)
-- ---------------------------------------------------------------------
create or replace function v2.feed(
  p_scope   text default 'home',          -- 'home' | 'actor' | 'all'
  p_actor   uuid default null,
  p_before  timestamptz default null,
  p_limit   int default 20,
  p_post    uuid default null             -- fetch one post by id (ignores scope)
)
returns table (
  id uuid, kind v2.post_kind, body text, match_id uuid, created_at timestamptz, edited_at timestamptz,
  author_actor_id uuid, author_kind v2.actor_kind, author_handle text, author_name text, author_color text,
  author_verified boolean, posted_by uuid, like_count bigint, comment_count bigint, liked_by_me boolean
)
language sql
stable
set search_path = ''
as $$
  with me as (
    select p.id as profile_id, p.actor_id from v2.profiles p where p.id = (select auth.uid())
  ),
  my_follows as (
    select f.followee_actor_id from v2.follows f where f.follower_profile_id = (select auth.uid())
  )
  select po.id, po.kind, po.body, po.match_id, po.created_at, po.edited_at,
         a.id, a.kind, a.handle::text, a.display_name, a.avatar_color, a.verified_at is not null,
         po.posted_by,
         (select count(*) from v2.post_likes l where l.post_id = po.id),
         (select count(*) from v2.post_comments c where c.post_id = po.id),
         exists (select 1 from v2.post_likes l where l.post_id = po.id and l.profile_id = (select auth.uid()))
  from v2.posts po
  join v2.actors a on a.id = po.author_actor_id
  where (p_post is null or po.id = p_post)
    and (p_before is null or po.created_at < p_before)
    and case when p_post is not null then true else case p_scope
      when 'actor' then po.author_actor_id = p_actor
      when 'all' then true
      else (
        not exists (select 1 from my_follows)
        or po.author_actor_id in (select actor_id from me)
        or po.author_actor_id in (select followee_actor_id from my_follows)
        or (po.kind = 'activity' and exists (
              select 1 from v2.matches m
              join v2.teams t on t.id in (m.home_team_id, m.away_team_id)
              join v2.organizations o on o.id = t.org_id
              where m.id = po.match_id and o.actor_id in (select followee_actor_id from my_follows)))
      )
    end end
  order by po.created_at desc, po.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;
grant execute on function v2.feed(text, uuid, timestamptz, int, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Messaging
-- ---------------------------------------------------------------------
create table v2.conversations (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  last_message_at  timestamptz not null default now()
);

create table v2.conversation_members (
  conversation_id  uuid not null references v2.conversations (id) on delete cascade,
  profile_id       uuid not null references v2.profiles (id) on delete cascade,
  last_read_at     timestamptz not null default '-infinity', -- never read until opened
  primary key (conversation_id, profile_id)
);
create index conversation_members_profile_idx on v2.conversation_members (profile_id);

create table v2.messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references v2.conversations (id) on delete cascade,
  sender_id        uuid not null references v2.profiles (id) on delete cascade default auth.uid(),
  body             text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at       timestamptz not null default now()
);
create index messages_conversation_idx on v2.messages (conversation_id, created_at desc);

create or replace function private.is_conversation_member(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from v2.conversation_members
    where conversation_id = p_conversation and profile_id = (select auth.uid())
  );
$$;
revoke execute on function private.is_conversation_member(uuid) from public, anon, authenticated;
grant execute on function private.is_conversation_member(uuid) to authenticated;

create or replace function private.bump_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update v2.conversations set last_message_at = new.created_at where id = new.conversation_id;
  update v2.conversation_members set last_read_at = new.created_at
   where conversation_id = new.conversation_id and profile_id = new.sender_id;
  return null;
end;
$$;
revoke execute on function private.bump_conversation() from public, anon, authenticated;
create trigger messages_bump after insert on v2.messages for each row execute function private.bump_conversation();

-- Opens (or returns) the direct conversation with another person.
create or replace function v2.start_direct_conversation(p_other uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  conv uuid;
  other_dob date;
begin
  if uid is null or not exists (select 1 from v2.profiles where id = uid) then
    raise exception 'Finish setting up your profile first' using errcode = '28000';
  end if;
  if p_other = uid then raise exception 'You can''t message yourself' using errcode = '22023'; end if;
  if not exists (select 1 from v2.profiles where id = p_other) then
    raise exception 'No such person' using errcode = 'P0002';
  end if;

  select c.id into conv
  from v2.conversations c
  where exists (select 1 from v2.conversation_members m where m.conversation_id = c.id and m.profile_id = uid)
    and exists (select 1 from v2.conversation_members m where m.conversation_id = c.id and m.profile_id = p_other)
    and (select count(*) from v2.conversation_members m where m.conversation_id = c.id) = 2
  limit 1;
  if conv is not null then return conv; end if;

  -- D-11: under-18s only get new conversations from people they follow.
  select date_of_birth into other_dob from v2.profile_private where profile_id = p_other;
  if other_dob is not null and other_dob > (current_date - interval '18 years') and not exists (
    select 1 from v2.follows f
    where f.follower_profile_id = p_other
      and f.followee_actor_id = (select actor_id from v2.profiles where id = uid)
  ) then
    raise exception 'This person only accepts messages from people they follow' using errcode = '42501';
  end if;

  insert into v2.conversations default values returning id into conv;
  insert into v2.conversation_members (conversation_id, profile_id) values (conv, uid), (conv, p_other);
  return conv;
end;
$$;

-- My conversations with the other person's details, last message, unread count.
create or replace function v2.my_conversations()
returns table (
  conversation_id uuid, last_message_at timestamptz, last_body text, last_sender uuid, unread bigint,
  other_profile_id uuid, other_handle text, other_name text, other_color text
)
language sql
stable
set search_path = ''
as $$
  select c.id, c.last_message_at,
         lm.body, lm.sender_id,
         (select count(*) from v2.messages m
           where m.conversation_id = c.id and m.sender_id <> me.profile_id and m.created_at > me.last_read_at),
         op.id, a.handle::text, a.display_name, a.avatar_color
  from v2.conversation_members me
  join v2.conversations c on c.id = me.conversation_id
  join v2.conversation_members other on other.conversation_id = c.id and other.profile_id <> me.profile_id
  join v2.profiles op on op.id = other.profile_id
  join v2.actors a on a.id = op.actor_id
  left join lateral (
    select m.body, m.sender_id from v2.messages m
    where m.conversation_id = c.id order by m.created_at desc limit 1
  ) lm on true
  where me.profile_id = (select auth.uid())
  order by c.last_message_at desc
  limit 100;
$$;

revoke execute on function v2.start_direct_conversation(uuid) from public, anon;
revoke execute on function v2.my_conversations() from public, anon;
grant execute on function v2.start_direct_conversation(uuid) to authenticated;
grant execute on function v2.my_conversations() to authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table v2.posts enable row level security;
alter table v2.post_likes enable row level security;
alter table v2.post_comments enable row level security;
alter table v2.conversations enable row level security;
alter table v2.conversation_members enable row level security;
alter table v2.messages enable row level security;

revoke insert, update, delete on v2.posts, v2.post_likes, v2.post_comments,
  v2.conversations, v2.conversation_members, v2.messages from authenticated;
revoke select on v2.conversations, v2.conversation_members, v2.messages from anon;

grant insert (author_actor_id, body), update (body), delete on v2.posts to authenticated;
grant insert (post_id), delete on v2.post_likes to authenticated;
grant insert (post_id, body), delete on v2.post_comments to authenticated;
grant update (last_read_at) on v2.conversation_members to authenticated;
grant insert (conversation_id, body) on v2.messages to authenticated;

create policy "posts: public read" on v2.posts for select using (true);
create policy "posts: write as yourself or a permitted org" on v2.posts for insert to authenticated
  with check (kind = 'post' and match_id is null and posted_by = (select auth.uid())
              and (select private.can_post_as(author_actor_id)));
create policy "posts: author edits" on v2.posts for update to authenticated
  using (kind = 'post' and (select private.can_post_as(author_actor_id)));
create policy "posts: author deletes" on v2.posts for delete to authenticated
  using ((select private.can_post_as(author_actor_id)));

create policy "likes: public read" on v2.post_likes for select using (true);
create policy "likes: like as yourself" on v2.post_likes for insert to authenticated
  with check (profile_id = (select auth.uid()));
create policy "likes: unlike own" on v2.post_likes for delete to authenticated
  using (profile_id = (select auth.uid()));

create policy "comments: public read" on v2.post_comments for select using (true);
create policy "comments: comment as yourself" on v2.post_comments for insert to authenticated
  with check (profile_id = (select auth.uid()));
create policy "comments: author or post owner deletes" on v2.post_comments for delete to authenticated
  using (
    profile_id = (select auth.uid())
    or exists (select 1 from v2.posts p where p.id = post_id and (select private.can_post_as(p.author_actor_id)))
  );

create policy "conversations: members read" on v2.conversations for select to authenticated
  using ((select private.is_conversation_member(id)));
create policy "conversation_members: members read" on v2.conversation_members for select to authenticated
  using ((select private.is_conversation_member(conversation_id)));
create policy "conversation_members: mark own read" on v2.conversation_members for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "messages: members read" on v2.messages for select to authenticated
  using ((select private.is_conversation_member(conversation_id)));
create policy "messages: members send as themselves" on v2.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and (select private.is_conversation_member(conversation_id)));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'v2' and tablename = 'messages') then
    alter publication supabase_realtime add table v2.messages;
  end if;
end $$;
