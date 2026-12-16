-- 0012 feedback round 2:
--   1. unique team names (case-insensitive); a friendly typed against an
--      existing name reuses that team
--   2. "on The Scout?" check for a team (unclaimed teams can't confirm)
--   3. delete a friendly result
--   4. delete a team
--   5. visitor requests to join a tournament (contact name + phone)
-- Additive; replaces v2.create_team and v2.log_friendly bodies only.

-- ---------------------------------------------------------------------
-- 1. Unique team names
-- ---------------------------------------------------------------------
-- Existing duplicates (the shared demo has some) keep the oldest name;
-- later ones get " 2", " 3"… so the index can be built.
with ranked as (
  select id, name,
         row_number() over (partition by lower(btrim(name)) order by created_at, id) as n
    from v2.teams
)
update v2.teams t
   set name = left(btrim(r.name), 56) || ' ' || r.n
  from ranked r
 where r.id = t.id and r.n > 1;

create unique index if not exists teams_name_unique on v2.teams (lower(btrim(name)));

-- A readable message before the index's generic one.
create or replace function private.team_name_free()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  if (tg_op = 'INSERT' or lower(new.name) <> lower(btrim(old.name)))
     and exists (select 1 from v2.teams where lower(btrim(name)) = lower(new.name) and id <> new.id) then
    raise exception 'A team called “%” already exists. Pick another name.', new.name using errcode = '23505';
  end if;
  return new;
end;
$$;
revoke execute on function private.team_name_free() from public, anon, authenticated;
drop trigger if exists teams_name_free on v2.teams;
create trigger teams_name_free before insert or update of name on v2.teams
  for each row execute function private.team_name_free();

-- Typed opponent that matches an existing team → use that team.
create or replace function v2.log_friendly(
  p_my_team       uuid,
  p_opponent      uuid,
  p_opponent_name text,
  p_my_home       boolean,
  p_kickoff       timestamptz,
  p_venue         text,
  p_my_score      int,
  p_their_score   int,
  p_timezone      text default 'UTC'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  opp uuid := p_opponent;
  my_org uuid;
  new_actor uuid;
  new_org uuid;
  mid uuid;
  i int;
begin
  select org_id into my_org from v2.teams where id = p_my_team;
  if my_org is null or not private.has_org_permission(my_org, 'match.score_own') then
    raise exception 'You can only log results for teams you run' using errcode = '42501';
  end if;
  if p_my_score is null or p_their_score is null or p_my_score not between 0 and 99 or p_their_score not between 0 and 99 then
    raise exception 'Enter both scores (0–99)' using errcode = '22023';
  end if;
  if p_kickoff is not null and p_kickoff > now() + interval '1 day' then
    raise exception 'You can only log matches that have been played' using errcode = '22023';
  end if;
  if opp is null then
    if char_length(btrim(coalesce(p_opponent_name, ''))) < 2 then
      raise exception 'Name the opponent' using errcode = '22023';
    end if;
    select id into opp from v2.teams where lower(btrim(name)) = lower(btrim(p_opponent_name));
  end if;
  if opp is null then
    -- Unclaimed opponent: an organisation with no members (nobody can confirm for it yet).
    insert into v2.actors (kind, handle, display_name)
    values ('organization', private.unique_handle(p_opponent_name), left(btrim(p_opponent_name), 60))
    returning id into new_actor;
    insert into v2.organizations (actor_id, kind, created_by)
    values (new_actor, 'community', uid) returning id into new_org;
    insert into v2.teams (org_id, slug, name, kind, created_by)
    values (new_org, private.unique_slug(p_opponent_name, 'teams'), left(btrim(p_opponent_name), 60), 'community', uid)
    returning id into opp;
  end if;
  if opp = p_my_team then raise exception 'Pick a different opponent' using errcode = '22023'; end if;

  insert into v2.matches (kind, home_team_id, away_team_id, kickoff_at, timezone, venue, status,
                          logged_by_team, created_by)
  values ('friendly',
          case when p_my_home then p_my_team else opp end,
          case when p_my_home then opp else p_my_team end,
          coalesce(p_kickoff, now()), coalesce(nullif(p_timezone, ''), 'UTC'), nullif(btrim(p_venue), ''),
          'finished', p_my_team, uid)
  returning id into mid;

  for i in 1 .. p_my_score loop
    insert into v2.match_events (match_id, team_id, type, created_by) values (mid, p_my_team, 'goal', uid);
  end loop;
  for i in 1 .. p_their_score loop
    insert into v2.match_events (match_id, team_id, type, created_by) values (mid, opp, 'goal', uid);
  end loop;

  -- Teams not on The Scout have no admins, so nobody is asked to confirm.
  perform private.notify_team_admins(opp, 'friendly_confirm', mid);
  insert into audit.match_log (match_id, action, actor_id) values (mid, 'friendly_logged', uid);
  return mid;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Is a team on The Scout? (anyone runs it)
-- ---------------------------------------------------------------------
create or replace function v2.team_on_scout(p_team uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from v2.teams t join v2.organization_members m on m.org_id = t.org_id where t.id = p_team
  );
$$;
revoke execute on function v2.team_on_scout(uuid) from public;
grant execute on function v2.team_on_scout(uuid) to anon, authenticated;

-- An unclaimed team (no members) that no longer plays any match is removed
-- with its little organisation. Used after deleting friendlies/teams.
create or replace function private.drop_orphan_unclaimed_team(p_team uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare t v2.teams; o v2.organizations;
begin
  select * into t from v2.teams where id = p_team;
  if not found or v2.team_on_scout(p_team) then return; end if;
  if exists (select 1 from v2.matches where home_team_id = p_team or away_team_id = p_team)
     or exists (select 1 from v2.entries where team_id = p_team)
     or exists (select 1 from v2.team_memberships where team_id = p_team) then
    return;
  end if;
  delete from v2.teams where id = p_team;
  select * into o from v2.organizations where id = t.org_id;
  if found and not exists (select 1 from v2.teams where org_id = o.id)
     and not exists (select 1 from v2.competitions where org_id = o.id) then
    delete from v2.organizations where id = o.id;
    delete from v2.actors where id = o.actor_id;
  end if;
end;
$$;
revoke execute on function private.drop_orphan_unclaimed_team(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Delete a friendly result
-- ---------------------------------------------------------------------
-- The logger (or the logging team's admins) can delete it, unless both
-- teams confirmed it: then it is the other team's record too.
create or replace function v2.delete_friendly(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare m v2.matches; opp uuid;
begin
  select * into m from v2.matches where id = p_match;
  if not found or m.kind <> 'friendly' then
    raise exception 'Friendly not found' using errcode = 'P0002';
  end if;
  if not (m.created_by = (select auth.uid())
          or (m.logged_by_team is not null and private.can_manage_team(m.logged_by_team))) then
    raise exception 'Only the team that logged this friendly can delete it' using errcode = '42501';
  end if;
  if m.trust = 'confirmed' then
    raise exception 'Both teams confirmed this result, so it can''t be deleted' using errcode = 'P0001';
  end if;
  opp := case when m.logged_by_team = m.home_team_id then m.away_team_id else m.home_team_id end;
  delete from v2.matches where id = p_match;
  insert into audit.match_log (match_id, action, actor_id) values (p_match, 'friendly_deleted', (select auth.uid()));
  perform private.drop_orphan_unclaimed_team(opp);
end;
$$;
revoke execute on function v2.delete_friendly(uuid) from public, anon;
grant execute on function v2.delete_friendly(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Delete a team
-- ---------------------------------------------------------------------
-- Owners only. Teams that played in a tournament, or appear in another
-- team's friendly records, stay (other people's history depends on them).
-- Deletes its own friendlies, its roster and, when nothing else uses it,
-- the organisation created for it.
create or replace function v2.delete_team(p_team uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare t v2.teams; opp uuid; m record; -- opp: reused for the org's actor id
begin
  select * into t from v2.teams where id = p_team;
  if not found then raise exception 'Team not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from v2.organization_members
                  where org_id = t.org_id and profile_id = (select auth.uid()) and role = 'owner') then
    raise exception 'Only the team''s owner can delete it' using errcode = '42501';
  end if;
  if exists (select 1 from v2.entries where team_id = p_team)
     or exists (select 1 from v2.matches where (home_team_id = p_team or away_team_id = p_team) and edition_id is not null) then
    raise exception 'This team has played in a tournament, so it stays on record' using errcode = 'P0001';
  end if;
  if exists (select 1 from v2.matches
              where (home_team_id = p_team or away_team_id = p_team)
                and (logged_by_team is distinct from p_team or trust = 'confirmed')) then
    raise exception 'Another team has this team in its results. Delete those friendlies first, or keep the team'
      using errcode = 'P0001';
  end if;

  for m in select id, case when home_team_id = p_team then away_team_id else home_team_id end as other
             from v2.matches where logged_by_team = p_team loop
    delete from v2.matches where id = m.id;
    insert into audit.match_log (match_id, action, actor_id) values (m.id, 'friendly_deleted', (select auth.uid()));
    perform private.drop_orphan_unclaimed_team(m.other);
  end loop;

  delete from v2.team_memberships where team_id = p_team;
  delete from v2.teams where id = p_team;
  if not exists (select 1 from v2.teams where org_id = t.org_id)
     and not exists (select 1 from v2.competitions where org_id = t.org_id)
     and (select kind from v2.organizations where id = t.org_id) = 'community' then
    -- The actor goes after its organisation (organizations.actor_id is restrict).
    select actor_id into opp from v2.organizations where id = t.org_id;
    delete from v2.organizations where id = t.org_id;
    delete from v2.actors where id = opp;
  end if;
end;
$$;
revoke execute on function v2.delete_team(uuid) from public, anon;
grant execute on function v2.delete_team(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Requests to join a tournament
-- ---------------------------------------------------------------------
create table if not exists v2.entry_requests (
  id            uuid primary key default gen_random_uuid(),
  edition_id    uuid not null references v2.competition_editions (id) on delete cascade,
  requested_by  uuid not null references v2.profiles (id) on delete cascade,
  team_id       uuid references v2.teams (id) on delete cascade,
  team_name     text check (team_name is null or char_length(team_name) between 2 and 60),
  contact_name  text not null check (char_length(contact_name) between 2 and 60),
  phone         text not null check (phone ~ '^\+?[0-9][0-9 ()-]{5,19}$'),
  note          text check (note is null or char_length(note) <= 280),
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  decided_by    uuid references v2.profiles (id) on delete set null,
  decided_at    timestamptz,
  created_at    timestamptz not null default now(),
  check (team_id is not null or team_name is not null)
);
create unique index if not exists entry_requests_one_pending
  on v2.entry_requests (edition_id, requested_by) where status = 'pending';
create index if not exists entry_requests_edition on v2.entry_requests (edition_id, status);

alter table v2.entry_requests enable row level security;
revoke all on v2.entry_requests from anon, authenticated;
grant select on v2.entry_requests to authenticated;
-- Phone numbers: only the requester and the tournament's organisers.
create policy "entry_requests: requester and organisers read" on v2.entry_requests for select to authenticated
  using (requested_by = (select auth.uid()) or (select private.is_edition_staff(edition_id, true)));

alter table v2.notifications drop constraint if exists notifications_kind_check;
alter table v2.notifications add constraint notifications_kind_check check (kind in (
  'team_invite', 'team_invite_accepted', 'team_invite_declined',
  'claim_request', 'claim_approved', 'claim_rejected',
  'entry_invite', 'entry_invite_accepted', 'entry_invite_declined',
  'friendly_confirm', 'friendly_confirmed', 'friendly_disputed',
  'team_access_granted', 'entry_joined',
  'entry_request', 'entry_request_accepted', 'entry_request_declined'));

create or replace function v2.request_entry(
  p_edition   uuid,
  p_contact   text,
  p_phone     text,
  p_team      uuid default null,  -- one of the requester's teams, or
  p_team_name text default null,  -- a new team, created when accepted
  p_note      text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  e v2.competition_editions;
  rid uuid;
  staff uuid;
  phone text := regexp_replace(btrim(coalesce(p_phone, '')), '\s+', ' ', 'g');
begin
  if uid is null or not exists (select 1 from v2.profiles where id = uid) then
    raise exception 'Finish setting up your profile first' using errcode = '28000';
  end if;
  select * into e from v2.competition_editions where id = p_edition;
  if not found then raise exception 'Tournament not found' using errcode = 'P0002'; end if;
  if e.concluded_at is not null then raise exception 'This tournament has finished' using errcode = 'P0001'; end if;
  if private.is_edition_staff(p_edition, false) then
    raise exception 'You run this tournament: add teams from Manage' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_contact, ''))) < 2 then
    raise exception 'Add a contact name' using errcode = '22023';
  end if;
  if phone !~ '^\+?[0-9][0-9 ()-]{5,19}$' then
    raise exception 'Enter a phone number the organiser can call (digits, spaces, + ( ) -)' using errcode = '22023';
  end if;
  if p_team is not null then
    if not private.can_manage_team(p_team) then
      raise exception 'You can only enter teams you manage' using errcode = '42501';
    end if;
    if exists (select 1 from v2.entries where edition_id = p_edition and team_id = p_team) then
      raise exception 'Your team is already in this tournament' using errcode = '23505';
    end if;
  else
    if char_length(btrim(coalesce(p_team_name, ''))) < 2 then
      raise exception 'Name your team' using errcode = '22023';
    end if;
    if exists (select 1 from v2.teams where lower(btrim(name)) = lower(btrim(p_team_name))) then
      raise exception 'A team called “%” is already on The Scout. If it''s yours, ask its admin for access and pick it here', btrim(p_team_name)
        using errcode = '23505';
    end if;
  end if;
  if exists (select 1 from v2.entry_requests where edition_id = p_edition and requested_by = uid and status = 'pending') then
    raise exception 'You already asked to join: the organiser will get back to you' using errcode = '23505';
  end if;

  insert into v2.entry_requests (edition_id, requested_by, team_id, team_name, contact_name, phone, note)
  values (p_edition, uid, p_team, case when p_team is null then left(btrim(p_team_name), 60) end,
          left(btrim(p_contact), 60), phone, nullif(left(btrim(coalesce(p_note, '')), 280), ''))
  returning id into rid;
  for staff in select profile_id from v2.competition_staff where edition_id = p_edition and role = 'organizer' loop
    perform private.notify(staff, 'entry_request', p_team, null, p_edition, rid);
  end loop;
  return rid;
end;
$$;

-- Organiser accepts (the team enters; a typed team is created for the
-- requester, who owns it) or declines.
create or replace function v2.resolve_entry_request(p_request uuid, p_accept boolean, p_group text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  r v2.entry_requests;
  e v2.competition_editions;
  team uuid;
  grp text := nullif(upper(btrim(coalesce(p_group, ''))), '');
  new_actor uuid;
  new_org uuid;
begin
  select * into r from v2.entry_requests where id = p_request for update;
  if not found then raise exception 'Request not found' using errcode = 'P0002'; end if;
  if not private.is_edition_staff(r.edition_id, true) then
    raise exception 'Only organisers can answer join requests' using errcode = '42501';
  end if;
  if r.status <> 'pending' then raise exception 'This request was already answered' using errcode = 'P0001'; end if;
  select * into e from v2.competition_editions where id = r.edition_id;

  if p_accept then
    team := r.team_id;
    if team is null then
      if exists (select 1 from v2.teams where lower(btrim(name)) = lower(btrim(r.team_name))) then
        raise exception 'A team called “%” now exists: decline and ask them to request with that team', r.team_name
          using errcode = '23505';
      end if;
      insert into v2.actors (kind, handle, display_name)
      values ('organization', private.unique_handle(r.team_name), r.team_name) returning id into new_actor;
      insert into v2.organizations (actor_id, kind, created_by)
      values (new_actor, 'community', r.requested_by) returning id into new_org;
      insert into v2.organization_members (org_id, profile_id, role) values (new_org, r.requested_by, 'owner');
      insert into v2.teams (org_id, slug, name, kind, created_by)
      values (new_org, private.unique_slug(r.team_name, 'teams'), r.team_name, 'community', r.requested_by)
      returning id into team;
    elsif exists (select 1 from v2.entries where edition_id = r.edition_id and team_id = team) then
      raise exception 'That team is already in this tournament' using errcode = '23505';
    end if;
    if e.format = 'groups' and grp is null then
      select group_label into grp from v2.entries
       where edition_id = e.id and group_label is not null
       group by group_label order by count(*), group_label limit 1;
      grp := coalesce(grp, 'A');
    elsif e.format <> 'groups' then
      grp := null;
    end if;
    insert into v2.entries (edition_id, team_id, group_label) values (e.id, team, grp);
    update v2.entry_requests set status = 'accepted', team_id = team, decided_by = uid, decided_at = now()
     where id = p_request;
  else
    update v2.entry_requests set status = 'declined', decided_by = uid, decided_at = now() where id = p_request;
  end if;
  perform private.notify(r.requested_by, case when p_accept then 'entry_request_accepted' else 'entry_request_declined' end,
                         team, null, r.edition_id, p_request);
end;
$$;

revoke execute on function v2.request_entry(uuid, text, text, uuid, text, text) from public, anon;
revoke execute on function v2.resolve_entry_request(uuid, boolean, text) from public, anon;
grant execute on function v2.request_entry(uuid, text, text, uuid, text, text) to authenticated;
grant execute on function v2.resolve_entry_request(uuid, boolean, text) to authenticated;
