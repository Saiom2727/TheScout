-- =====================================================================
-- The Scout V2 · 0004 · Competitions, matches, events, audit history
-- =====================================================================
-- competitions          a named competition (e.g. "Sunday Super League")
-- competition_editions  one season of it: format, dates, venue timezone,
--                       points rules. URLs use the edition slug.
-- competition_staff     organisers and scorekeepers (VER-1, VER-7/9)
-- entries               teams entered (organisers may only enter teams
--                       they manage; cross-club entry invites come later)
-- matches               kind competition | friendly | pickup (FOOT-10)
-- match_events          goals/cards; drive the score via trigger
-- audit.match_event_history  append-only record of every change (VER-10)
-- =====================================================================

create type v2.competition_format as enum ('league', 'groups', 'knockout');
create type v2.staff_role as enum ('organizer', 'scorekeeper');
create type v2.match_kind as enum ('competition', 'friendly', 'pickup');
create type v2.match_status as enum ('scheduled', 'live', 'finished', 'postponed', 'cancelled');
create type v2.event_type as enum ('goal', 'penalty_goal', 'own_goal', 'penalty_miss', 'yellow_card', 'red_card');

create table v2.competitions (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid references v2.organizations (id) on delete set null,
  name        text not null check (char_length(btrim(name)) between 3 and 80),
  sport       text not null default 'football',
  created_by  uuid references v2.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table v2.competition_editions (
  id              uuid primary key default gen_random_uuid(),
  competition_id  uuid not null references v2.competitions (id) on delete cascade,
  slug            extensions.citext not null unique check (slug::text ~ '^[a-z0-9-]{3,60}$'),
  season_label    text not null check (char_length(btrim(season_label)) between 1 and 20),
  format          v2.competition_format not null default 'league',
  starts_on       date,
  ends_on         date,
  timezone        text not null default 'UTC' check (char_length(timezone) <= 64),
  location        text check (char_length(location) <= 120),
  description     text check (char_length(description) <= 2000),
  match_minutes   int not null default 90 check (match_minutes between 10 and 150),
  points_win      int not null default 3 check (points_win between 0 and 10),
  points_draw     int not null default 1 check (points_draw between 0 and 10),
  points_loss     int not null default 0 check (points_loss between 0 and 10),
  primary_color   text not null default '#0c0d10' check (private.is_hex_color(primary_color)),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index competition_editions_competition_idx on v2.competition_editions (competition_id);

create table v2.competition_staff (
  edition_id  uuid not null references v2.competition_editions (id) on delete cascade,
  profile_id  uuid not null references v2.profiles (id) on delete cascade,
  role        v2.staff_role not null,
  added_by    uuid references v2.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (edition_id, profile_id)
);
create index competition_staff_profile_idx on v2.competition_staff (profile_id);

create table v2.entries (
  edition_id   uuid not null references v2.competition_editions (id) on delete cascade,
  team_id      uuid not null references v2.teams (id) on delete restrict,
  group_label  text check (group_label ~ '^[A-Za-z0-9]{1,4}$'),
  created_at   timestamptz not null default now(),
  primary key (edition_id, team_id)
);
create index entries_team_idx on v2.entries (team_id);

create table v2.matches (
  id            uuid primary key default gen_random_uuid(),
  kind          v2.match_kind not null default 'competition',
  edition_id    uuid references v2.competition_editions (id) on delete cascade,
  round_label   text check (char_length(round_label) <= 40),
  home_team_id  uuid not null references v2.teams (id) on delete restrict,
  away_team_id  uuid not null references v2.teams (id) on delete restrict,
  kickoff_at    timestamptz,
  timezone      text not null default 'UTC' check (char_length(timezone) <= 64),
  venue         text check (char_length(venue) <= 120),
  status        v2.match_status not null default 'scheduled',
  home_score    int not null default 0 check (home_score >= 0),
  away_score    int not null default 0 check (away_score >= 0),
  home_pens     int check (home_pens >= 0),
  away_pens     int check (away_pens >= 0),
  created_by    uuid references v2.profiles (id) on delete set null default auth.uid(),
  finalized_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (home_team_id <> away_team_id),
  check (kind <> 'competition' or edition_id is not null),
  check ((home_pens is null) = (away_pens is null))
);
create index matches_edition_idx on v2.matches (edition_id, kickoff_at);
create index matches_home_idx on v2.matches (home_team_id, kickoff_at desc);
create index matches_away_idx on v2.matches (away_team_id, kickoff_at desc);
create index matches_status_idx on v2.matches (status) where status = 'live';

create table v2.match_events (
  id                    uuid primary key default gen_random_uuid(),
  match_id              uuid not null references v2.matches (id) on delete cascade,
  team_id               uuid not null references v2.teams (id) on delete restrict,
  membership_id         uuid references v2.team_memberships (id) on delete restrict,
  assist_membership_id  uuid references v2.team_memberships (id) on delete restrict,
  type                  v2.event_type not null,
  minute                int check (minute between 0 and 150),
  created_by            uuid references v2.profiles (id) on delete set null default auth.uid(),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (assist_membership_id is null or type = 'goal'),
  check (assist_membership_id is null or assist_membership_id <> membership_id)
);
create index match_events_match_idx on v2.match_events (match_id, minute);
create index match_events_membership_idx on v2.match_events (membership_id);
create index match_events_assist_idx on v2.match_events (assist_membership_id);

create table audit.match_event_history (
  id        bigint generated always as identity primary key,
  match_id  uuid not null,
  event_id  uuid not null,
  action    text not null check (action in ('insert', 'update', 'delete')),
  old_row   jsonb,
  new_row   jsonb,
  actor_id  uuid,
  at        timestamptz not null default now()
);
create index match_event_history_match_idx on audit.match_event_history (match_id, at);

create trigger competitions_updated_at before update on v2.competitions for each row execute function private.set_updated_at();
create trigger competition_editions_updated_at before update on v2.competition_editions for each row execute function private.set_updated_at();
create trigger matches_updated_at before update on v2.matches for each row execute function private.set_updated_at();
create trigger match_events_updated_at before update on v2.match_events for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- Permission helpers
-- ---------------------------------------------------------------------
create or replace function private.is_edition_staff(p_edition uuid, p_organizer_only boolean default false)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from v2.competition_staff s
    where s.edition_id = p_edition
      and s.profile_id = (select auth.uid())
      and (not p_organizer_only or s.role = 'organizer')
  );
$$;

create or replace function private.can_score_match(p_match uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from v2.matches m
    where m.id = p_match
      and (
        (m.edition_id is not null and private.is_edition_staff(m.edition_id))
        or (m.kind <> 'competition' and exists (
              select 1 from v2.teams t
              where t.id in (m.home_team_id, m.away_team_id)
                and private.has_org_permission(t.org_id, 'match.score_own')))
      )
  );
$$;

create or replace function private.can_manage_match(p_match uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from v2.matches m
    where m.id = p_match
      and (
        (m.edition_id is not null and private.is_edition_staff(m.edition_id, true))
        or (m.kind <> 'competition' and m.created_by = (select auth.uid()))
      )
  );
$$;

revoke execute on function private.is_edition_staff(uuid, boolean) from public, anon, authenticated;
revoke execute on function private.can_score_match(uuid) from public, anon, authenticated;
revoke execute on function private.can_manage_match(uuid) from public, anon, authenticated;
grant execute on function private.is_edition_staff(uuid, boolean) to authenticated;
grant execute on function private.can_score_match(uuid) to authenticated;
grant execute on function private.can_manage_match(uuid) to authenticated;

-- Every edition keeps at least one organiser.
create or replace function private.keep_last_organizer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'organizer'
     and (tg_op = 'DELETE' or new.role <> 'organizer')
     and exists (select 1 from v2.competition_editions where id = old.edition_id)
     and not exists (
       select 1 from v2.competition_staff
       where edition_id = old.edition_id and role = 'organizer' and profile_id <> old.profile_id
     ) then
    raise exception 'A competition needs at least one organiser' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;
revoke execute on function private.keep_last_organizer() from public, anon, authenticated;
create trigger competition_staff_keep_organizer before update or delete on v2.competition_staff
  for each row execute function private.keep_last_organizer();

-- ---------------------------------------------------------------------
-- Match integrity
-- ---------------------------------------------------------------------
-- Competition matches: both teams must be entered in the edition.
create or replace function private.validate_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'competition' and (
       not exists (select 1 from v2.entries where edition_id = new.edition_id and team_id = new.home_team_id)
    or not exists (select 1 from v2.entries where edition_id = new.edition_id and team_id = new.away_team_id)
  ) then
    raise exception 'Both teams must be entered in this competition' using errcode = '23514';
  end if;
  if new.status = 'finished' and (tg_op = 'INSERT' or old.status <> 'finished') then
    new.finalized_at := now();
  elsif new.status <> 'finished' then
    new.finalized_at := null;
  end if;
  return new;
end;
$$;
revoke execute on function private.validate_match() from public, anon, authenticated;
create trigger matches_validate before insert or update on v2.matches
  for each row execute function private.validate_match();

create or replace function private.validate_match_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare m v2.matches;
begin
  select * into m from v2.matches where id = new.match_id;
  if new.team_id not in (m.home_team_id, m.away_team_id) then
    raise exception 'That team is not playing in this match' using errcode = '23514';
  end if;
  if new.membership_id is not null and not exists (
    select 1 from v2.team_memberships where id = new.membership_id and team_id = new.team_id and role = 'player'
  ) then
    raise exception 'That player is not on this team''s roster' using errcode = '23514';
  end if;
  if new.assist_membership_id is not null and not exists (
    select 1 from v2.team_memberships where id = new.assist_membership_id and team_id = new.team_id and role = 'player'
  ) then
    raise exception 'The assisting player is not on this team''s roster' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function private.validate_match_event() from public, anon, authenticated;
create trigger match_events_validate before insert or update on v2.match_events
  for each row execute function private.validate_match_event();

-- Goal events keep the score in step (own goals count for the opponent).
create or replace function private.apply_goal(p_match uuid, p_team uuid, p_type v2.event_type, p_delta int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m v2.matches;
  scoring uuid;
begin
  if p_type not in ('goal', 'penalty_goal', 'own_goal') then return; end if;
  select * into m from v2.matches where id = p_match;
  if not found then return; end if;
  scoring := case
    when p_type = 'own_goal' and p_team = m.home_team_id then m.away_team_id
    when p_type = 'own_goal' then m.home_team_id
    else p_team end;
  update v2.matches set
    home_score = greatest(0, home_score + case when scoring = m.home_team_id then p_delta else 0 end),
    away_score = greatest(0, away_score + case when scoring = m.away_team_id then p_delta else 0 end)
  where id = p_match;
end;
$$;
revoke execute on function private.apply_goal(uuid, uuid, v2.event_type, int) from public, anon, authenticated;

create or replace function private.match_event_effects()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.apply_goal(old.match_id, old.team_id, old.type, -1);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.apply_goal(new.match_id, new.team_id, new.type, 1);
  end if;

  insert into audit.match_event_history (match_id, event_id, action, old_row, new_row, actor_id)
  values (
    coalesce(new.match_id, old.match_id),
    coalesce(new.id, old.id),
    lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    (select auth.uid())
  );
  return null;
end;
$$;
revoke execute on function private.match_event_effects() from public, anon, authenticated;
create trigger match_events_effects after insert or update or delete on v2.match_events
  for each row execute function private.match_event_effects();

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------
create or replace function v2.create_competition(
  p_name          text,
  p_season_label  text,
  p_format        v2.competition_format default 'league',
  p_starts_on     date default null,
  p_ends_on       date default null,
  p_timezone      text default 'UTC',
  p_location      text default null,
  p_description   text default null,
  p_primary_color text default '#0c0d10',
  p_org_id        uuid default null
)
returns v2.competition_editions
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  comp uuid;
  result v2.competition_editions;
begin
  if uid is null or not exists (select 1 from v2.profiles where id = uid) then
    raise exception 'Finish setting up your profile first' using errcode = '28000';
  end if;
  if p_org_id is not null and not private.has_org_permission(p_org_id, 'match.arrange') then
    raise exception 'You can''t run competitions for that organisation' using errcode = '42501';
  end if;
  insert into v2.competitions (org_id, name, created_by) values (p_org_id, btrim(p_name), uid)
  returning id into comp;
  insert into v2.competition_editions (competition_id, slug, season_label, format, starts_on, ends_on,
                                       timezone, location, description, primary_color)
  values (comp, private.unique_slug(p_name || ' ' || p_season_label, 'competition_editions'),
          btrim(p_season_label), coalesce(p_format, 'league'), p_starts_on, p_ends_on,
          coalesce(nullif(btrim(p_timezone), ''), 'UTC'), nullif(btrim(p_location), ''),
          nullif(btrim(p_description), ''), coalesce(p_primary_color, '#0c0d10'))
  returning * into result;
  insert into v2.competition_staff (edition_id, profile_id, role, added_by) values (result.id, uid, 'organizer', uid);
  return result;
end;
$$;

-- Adds/changes a co-organiser or scorekeeper by handle (organisers only).
create or replace function v2.set_competition_staff(p_edition uuid, p_handle text, p_role v2.staff_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare target uuid;
begin
  if not private.is_edition_staff(p_edition, true) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select p.id into target
  from v2.profiles p join v2.actors a on a.id = p.actor_id
  where a.handle = lower(btrim(p_handle))::extensions.citext;
  if target is null then raise exception 'No person with that handle' using errcode = 'P0002'; end if;
  insert into v2.competition_staff (edition_id, profile_id, role, added_by)
  values (p_edition, target, p_role, (select auth.uid()))
  on conflict (edition_id, profile_id) do update set role = excluded.role;
end;
$$;

-- Atomic manual score change for goals whose scorer isn't known.
create or replace function v2.adjust_score(p_match uuid, p_home boolean, p_delta int)
returns v2.matches
language plpgsql
security definer
set search_path = ''
as $$
declare result v2.matches;
begin
  if p_delta not in (-1, 1) then raise exception 'Delta must be ±1' using errcode = '22023'; end if;
  if not private.can_score_match(p_match) then raise exception 'Not allowed' using errcode = '42501'; end if;
  update v2.matches set
    home_score = case when p_home then greatest(0, home_score + p_delta) else home_score end,
    away_score = case when p_home then away_score else greatest(0, away_score + p_delta) end
  where id = p_match
  returning * into result;
  return result;
end;
$$;

revoke execute on function v2.create_competition(text, text, v2.competition_format, date, date, text, text, text, text, uuid) from public, anon;
revoke execute on function v2.set_competition_staff(uuid, text, v2.staff_role) from public, anon;
revoke execute on function v2.adjust_score(uuid, boolean, int) from public, anon;
grant execute on function v2.create_competition(text, text, v2.competition_format, date, date, text, text, text, text, uuid) to authenticated;
grant execute on function v2.set_competition_staff(uuid, text, v2.staff_role) to authenticated;
grant execute on function v2.adjust_score(uuid, boolean, int) to authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table v2.competitions enable row level security;
alter table v2.competition_editions enable row level security;
alter table v2.competition_staff enable row level security;
alter table v2.entries enable row level security;
alter table v2.matches enable row level security;
alter table v2.match_events enable row level security;

revoke insert, update, delete on v2.competitions, v2.competition_editions, v2.competition_staff,
  v2.entries, v2.matches, v2.match_events from authenticated;

grant update (name) on v2.competitions to authenticated;
grant update (season_label, format, starts_on, ends_on, timezone, location, description, match_minutes,
              points_win, points_draw, points_loss, primary_color) on v2.competition_editions to authenticated;
grant delete on v2.competition_editions, v2.competition_staff to authenticated;
grant insert (edition_id, team_id, group_label), update (group_label), delete on v2.entries to authenticated;
grant insert (kind, edition_id, round_label, home_team_id, away_team_id, kickoff_at, timezone, venue)
  on v2.matches to authenticated;
grant update (round_label, kickoff_at, timezone, venue, status, home_pens, away_pens) on v2.matches to authenticated;
grant delete on v2.matches to authenticated;
grant insert (match_id, team_id, membership_id, assist_membership_id, type, minute),
      update (team_id, membership_id, assist_membership_id, type, minute),
      delete on v2.match_events to authenticated;

create policy "competitions: public read" on v2.competitions for select using (true);
create policy "competitions: organisers rename" on v2.competitions for update to authenticated
  using (exists (select 1 from v2.competition_editions e
                 where e.competition_id = competitions.id and (select private.is_edition_staff(e.id, true))));

create policy "editions: public read" on v2.competition_editions for select using (true);
create policy "editions: organisers update" on v2.competition_editions for update to authenticated
  using ((select private.is_edition_staff(id, true)));
create policy "editions: organisers delete" on v2.competition_editions for delete to authenticated
  using ((select private.is_edition_staff(id, true)));

create policy "staff: public read" on v2.competition_staff for select using (true);
create policy "staff: organisers remove, anyone steps down" on v2.competition_staff for delete to authenticated
  using (profile_id = (select auth.uid()) or (select private.is_edition_staff(edition_id, true)));

create policy "entries: public read" on v2.entries for select using (true);
create policy "entries: organisers enter teams they manage" on v2.entries for insert to authenticated
  with check ((select private.is_edition_staff(edition_id, true)) and (select private.can_manage_team(team_id)));
create policy "entries: organisers update" on v2.entries for update to authenticated
  using ((select private.is_edition_staff(edition_id, true)));
create policy "entries: organisers remove" on v2.entries for delete to authenticated
  using ((select private.is_edition_staff(edition_id, true)));

create policy "matches: public read" on v2.matches for select using (true);
create policy "matches: organisers schedule" on v2.matches for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (
      (kind = 'competition' and (select private.is_edition_staff(edition_id, true)))
      -- Friendlies: for now, only between teams the creator manages
      -- (opponent acceptance arrives with the verification phase).
      or (kind = 'friendly' and edition_id is null
          and (select private.can_manage_team(home_team_id)) and (select private.can_manage_team(away_team_id)))
    )
  );
create policy "matches: scorers update" on v2.matches for update to authenticated
  using ((select private.can_score_match(id)));
create policy "matches: organisers delete" on v2.matches for delete to authenticated
  using ((select private.can_manage_match(id)));

create policy "match_events: public read" on v2.match_events for select using (true);
create policy "match_events: scorers insert" on v2.match_events for insert to authenticated
  with check ((select private.can_score_match(match_id)));
create policy "match_events: scorers update" on v2.match_events for update to authenticated
  using ((select private.can_score_match(match_id)));
create policy "match_events: scorers delete" on v2.match_events for delete to authenticated
  using ((select private.can_score_match(match_id)));

-- Realtime: live match pages subscribe to these tables.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'v2' and tablename = 'matches') then
      alter publication supabase_realtime add table v2.matches;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'v2' and tablename = 'match_events') then
      alter publication supabase_realtime add table v2.match_events;
    end if;
  end if;
end $$;
