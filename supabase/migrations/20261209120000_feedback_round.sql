-- =====================================================================
-- The Scout V2 · 0011 · Feedback round (2026-12-09)
-- =====================================================================
-- * Goal details replace "unknown" goals: after full time, logging a
--   goal (with or without a scorer) fills in an unattributed goal for
--   that side instead of adding one, so the score stays as entered.
--   Removing the detailed goal brings the unknown goal back.
-- * Friendlies can be locked by the team that logged them (organisers
--   still lock competition results). Locking a friendly freezes it
--   without changing its trust level.
-- * One captain per team (trigger); @handle invites carry position and
--   captain.
-- * Team access: give a person admin/owner rights over a team's
--   organisation, optionally handing over ownership and stepping down.
-- * Tournament invite links: organisers create a secret link; managers
--   of any team (new or existing) join the tournament through it.
-- * Knockout stage after the group stage (reuses the bracket engine).
-- * Conclude a tournament (champion + concluded_at).
-- Additive only; no existing rows are changed.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Detailed goals replace unknown goals after full time
-- ---------------------------------------------------------------------
alter table v2.match_events
  add column if not exists replaces_event uuid references v2.match_events (id) on delete set null;

create or replace function v2.log_event(
  p_match           uuid,
  p_team            uuid,
  p_type            text,
  p_membership      uuid default null,
  p_assist          uuid default null,
  p_minute          int default null,
  p_client_event_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing uuid;
  new_id uuid;
  m v2.matches;
  beneficiary uuid;
  placeholder uuid;
begin
  if not private.can_score_match(p_match) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_client_event_id is not null then
    select id into existing from v2.match_events where match_id = p_match and client_event_id = p_client_event_id;
    if existing is not null then return existing; end if; -- duplicate tap / retry
  end if;
  if p_type = 'motm' and exists (
    select 1 from v2.match_events where match_id = p_match and type::text = 'motm' and voided_at is null
  ) then
    raise exception 'Player of the match is already chosen. Undo it first.' using errcode = 'P0001';
  end if;
  if p_assist is not null and (p_type <> 'goal' or p_assist = p_membership) then
    raise exception 'Assists only go with a goal, by a different player' using errcode = '22023';
  end if;
  if p_minute is not null and (p_minute < 0 or p_minute > 150) then
    raise exception 'Minute must be between 0 and 150' using errcode = '22023';
  end if;

  -- After full time the score is already known: a goal fills in one of
  -- the side's unknown goals (oldest first, ones without a minute first).
  select * into m from v2.matches where id = p_match;
  if p_type in ('goal', 'penalty_goal', 'own_goal') and m.status = 'finished' then
    beneficiary := case
      when p_type <> 'own_goal' then p_team
      when p_team = m.home_team_id then m.away_team_id
      else m.home_team_id end;
    select id into placeholder from v2.match_events
     where match_id = p_match and team_id = beneficiary and type = 'goal'
       and membership_id is null and assist_membership_id is null and voided_at is null
     order by (minute is not null), seq
     limit 1;
  end if;

  insert into v2.match_events (match_id, team_id, membership_id, assist_membership_id, type, minute,
                               client_event_id, created_by, replaces_event)
  values (p_match, p_team, p_membership, p_assist, p_type::v2.event_type, p_minute,
          p_client_event_id, (select auth.uid()), placeholder)
  on conflict (match_id, client_event_id) where client_event_id is not null do nothing
  returning id into new_id;
  if new_id is null then
    select id into new_id from v2.match_events where match_id = p_match and client_event_id = p_client_event_id;
  elsif placeholder is not null then
    update v2.match_events set voided_at = now(), voided_by = (select auth.uid()) where id = placeholder;
  end if;
  return new_id;
end;
$$;

-- Voiding a goal that filled in an unknown goal brings the unknown goal back.
create or replace function v2.void_event(p_event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare ev v2.match_events;
begin
  select * into ev from v2.match_events where id = p_event;
  if not found or not private.can_score_match(ev.match_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if ev.voided_at is null then
    update v2.match_events set voided_at = now(), voided_by = (select auth.uid()) where id = p_event;
    if ev.replaces_event is not null then
      update v2.match_events set voided_at = null, voided_by = null
       where id = ev.replaces_event and voided_at is not null;
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Locking: organisers lock competition results (=> Verified); the
--    team that logged a friendly can lock it (trust unchanged).
-- ---------------------------------------------------------------------
create or replace function v2.lock_match(p_match uuid, p_lock boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare m v2.matches;
begin
  select * into m from v2.matches where id = p_match;
  if not found then raise exception 'Match not found' using errcode = 'P0002'; end if;

  if m.edition_id is not null then
    if not private.is_edition_staff(m.edition_id, true) then
      raise exception 'Only organisers can lock results' using errcode = '42501';
    end if;
    if p_lock then
      if m.status <> 'finished' then raise exception 'Set full time before locking' using errcode = 'P0001'; end if;
      update v2.matches set locked_at = now(), locked_by = (select auth.uid()), trust = 'verified' where id = p_match;
    else
      update v2.matches set locked_at = null, locked_by = null, trust = 'pending' where id = p_match;
    end if;
  else
    if not (m.created_by = (select auth.uid())
            or (m.logged_by_team is not null and private.can_manage_team(m.logged_by_team))) then
      raise exception 'Only the team that logged this match can lock it' using errcode = '42501';
    end if;
    if p_lock then
      if m.status <> 'finished' then raise exception 'Set full time before locking' using errcode = 'P0001'; end if;
      if m.trust = 'disputed' then
        raise exception 'This result is disputed: fix it and resubmit it first' using errcode = 'P0001';
      end if;
      update v2.matches set locked_at = now(), locked_by = (select auth.uid()) where id = p_match;
    else
      if m.trust = 'confirmed' then
        raise exception 'Both teams confirmed this result, so it stays locked' using errcode = 'P0001';
      end if;
      update v2.matches set locked_at = null, locked_by = null where id = p_match;
    end if;
  end if;
  insert into audit.match_log (match_id, action, actor_id)
  values (p_match, case when p_lock then 'lock' else 'unlock' end, (select auth.uid()));
end;
$$;

-- ---------------------------------------------------------------------
-- 3. One captain per team; invites carry position + captain
-- ---------------------------------------------------------------------
create or replace function private.one_captain()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_captain and new.status = 'active' and new.role = 'player' then
    update v2.team_memberships set is_captain = false
     where team_id = new.team_id and id <> new.id and is_captain;
  end if;
  return null;
end;
$$;
revoke execute on function private.one_captain() from public, anon, authenticated;
drop trigger if exists team_memberships_one_captain on v2.team_memberships;
create trigger team_memberships_one_captain
  after insert or update of is_captain, status on v2.team_memberships
  for each row when (new.is_captain) execute function private.one_captain();

drop function if exists v2.invite_to_team(uuid, text, v2.membership_role, int);
create or replace function v2.invite_to_team(
  p_team     uuid,
  p_handle   text,
  p_role     v2.membership_role default 'player',
  p_jersey   int default null,
  p_position v2.position default null,
  p_captain  boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invitee uuid;
  name text;
  new_id uuid;
begin
  if not private.can_manage_team(p_team) then
    raise exception 'Only team admins can invite' using errcode = '42501';
  end if;
  select p.id, a.display_name into invitee, name
    from v2.actors a join v2.profiles p on p.actor_id = a.id
   where a.handle = ltrim(btrim(p_handle), '@')::extensions.citext;
  if invitee is null then
    raise exception 'No player with that @handle' using errcode = 'P0002';
  end if;
  if exists (select 1 from v2.team_memberships
             where team_id = p_team and profile_id = invitee and role = p_role
               and status in ('invited', 'requested', 'active')) then
    raise exception 'They are already on this team or have a pending invite' using errcode = '23505';
  end if;
  insert into v2.team_memberships (team_id, profile_id, display_name, role, jersey_number, position, is_captain, status)
  values (p_team, invitee, name, p_role,
          case when p_role = 'player' then p_jersey end,
          case when p_role = 'player' then p_position end,
          p_role = 'player' and coalesce(p_captain, false),
          'invited')
  returning id into new_id;
  perform private.notify(invitee, 'team_invite', p_team, null, null, new_id);
  return new_id;
end;
$$;
revoke execute on function v2.invite_to_team(uuid, text, v2.membership_role, int, v2.position, boolean) from public, anon;
grant execute on function v2.invite_to_team(uuid, text, v2.membership_role, int, v2.position, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Notification kinds for the new flows
-- ---------------------------------------------------------------------
alter table v2.notifications drop constraint if exists notifications_kind_check;
alter table v2.notifications add constraint notifications_kind_check check (kind in (
  'team_invite', 'team_invite_accepted', 'team_invite_declined',
  'claim_request', 'claim_approved', 'claim_rejected',
  'entry_invite', 'entry_invite_accepted', 'entry_invite_declined',
  'friendly_confirm', 'friendly_confirmed', 'friendly_disputed',
  'team_access_granted', 'entry_joined'));

-- ---------------------------------------------------------------------
-- 5. Team access: add an admin/owner; optionally hand over ownership
-- ---------------------------------------------------------------------
-- p_role 'admin' | 'manager' | 'owner'. With p_step_down (owners only,
-- when granting 'owner'), the caller becomes an admin afterwards.
create or replace function v2.grant_team_access(
  p_team      uuid,
  p_handle    text,
  p_role      v2.org_role,
  p_step_down boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  org uuid;
  target uuid;
  caller_role v2.org_role;
begin
  select org_id into org from v2.teams where id = p_team;
  if org is null or not private.has_org_permission(org, 'org.manage_admins') then
    raise exception 'Only the team''s owners and admins can give access' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'admin', 'manager') then
    raise exception 'Pick owner, admin or manager' using errcode = '22023';
  end if;
  select role into caller_role from v2.organization_members where org_id = org and profile_id = uid;
  if p_role = 'owner' and caller_role <> 'owner' then
    raise exception 'Only owners can make someone an owner' using errcode = '42501';
  end if;
  select p.id into target
    from v2.profiles p join v2.actors a on a.id = p.actor_id
   where a.handle = ltrim(btrim(p_handle), '@')::extensions.citext;
  if target is null then raise exception 'No person with that @handle' using errcode = 'P0002'; end if;
  if target = uid then raise exception 'Pick someone else' using errcode = '22023'; end if;

  insert into v2.organization_members (org_id, profile_id, role, invited_by)
  values (org, target, p_role, uid)
  on conflict (org_id, profile_id) do update set role = excluded.role;

  if p_step_down then
    if p_role <> 'owner' then
      raise exception 'You can only step down when you hand over ownership' using errcode = '22023';
    end if;
    update v2.organization_members set role = 'admin' where org_id = org and profile_id = uid;
  end if;
  perform private.notify(target, 'team_access_granted', p_team);
end;
$$;
revoke execute on function v2.grant_team_access(uuid, text, v2.org_role, boolean) from public, anon;
grant execute on function v2.grant_team_access(uuid, text, v2.org_role, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Tournament invite links
-- ---------------------------------------------------------------------
-- Separate table so the code is never public (editions are public read).
create table if not exists v2.edition_invite_links (
  edition_id  uuid primary key references v2.competition_editions (id) on delete cascade,
  code        text not null unique check (code ~ '^[a-f0-9]{32}$'),
  created_by  uuid references v2.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
alter table v2.edition_invite_links enable row level security;
revoke all on v2.edition_invite_links from anon, authenticated;
grant select on v2.edition_invite_links to authenticated;
create policy "edition_invite_links: organisers read" on v2.edition_invite_links for select to authenticated
  using ((select private.is_edition_staff(edition_id, true)));

alter table v2.competition_editions
  add column if not exists concluded_at timestamptz,
  add column if not exists champion_team_id uuid references v2.teams (id) on delete set null;

-- Organiser creates (or replaces) the link, or turns it off. Returns the code.
create or replace function v2.set_edition_invite_link(p_edition uuid, p_enable boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare new_code text;
begin
  if not private.is_edition_staff(p_edition, true) then
    raise exception 'Only organisers can manage the invite link' using errcode = '42501';
  end if;
  delete from v2.edition_invite_links where edition_id = p_edition;
  if not p_enable then return null; end if;
  new_code := replace(gen_random_uuid()::text, '-', '');
  insert into v2.edition_invite_links (edition_id, code, created_by)
  values (p_edition, new_code, (select auth.uid()));
  return new_code;
end;
$$;

-- What the join page shows (anyone holding the link, signed in or not).
create or replace function v2.edition_for_invite(p_code text)
returns table (edition_id uuid, slug text, name text, season_label text, format v2.competition_format,
               location text, primary_color text, concluded boolean, team_count int)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.slug::text, c.name, e.season_label, e.format, e.location, e.primary_color,
         e.concluded_at is not null,
         (select count(*)::int from v2.entries x where x.edition_id = e.id)
  from v2.edition_invite_links l
  join v2.competition_editions e on e.id = l.edition_id
  join v2.competitions c on c.id = e.competition_id
  where l.code = lower(btrim(p_code));
$$;

-- A team manager enters their team through the link. Group-stage
-- competitions put the team in the smallest group (organisers can move it).
create or replace function v2.join_edition_by_invite(p_code text, p_team uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  e v2.competition_editions;
  grp text;
  staff uuid;
begin
  if uid is null or not exists (select 1 from v2.profiles where id = uid) then
    raise exception 'Finish setting up your profile first' using errcode = '28000';
  end if;
  select ed.* into e from v2.edition_invite_links l join v2.competition_editions ed on ed.id = l.edition_id
   where l.code = lower(btrim(p_code));
  if not found then raise exception 'This invite link is no longer valid' using errcode = 'P0002'; end if;
  if e.concluded_at is not null then raise exception 'This tournament has finished' using errcode = 'P0001'; end if;
  if not private.can_manage_team(p_team) then
    raise exception 'You can only enter teams you manage' using errcode = '42501';
  end if;
  if exists (select 1 from v2.entries where edition_id = e.id and team_id = p_team) then
    raise exception 'Your team is already in this tournament' using errcode = '23505';
  end if;
  if e.format = 'groups' then
    select group_label into grp from v2.entries
     where edition_id = e.id and group_label is not null
     group by group_label order by count(*), group_label limit 1;
    grp := coalesce(grp, 'A');
  end if;
  insert into v2.entries (edition_id, team_id, group_label) values (e.id, p_team, grp);
  update v2.entry_invites set status = 'accepted', decided_by = uid, decided_at = now()
   where edition_id = e.id and team_id = p_team and status = 'invited';
  for staff in select profile_id from v2.competition_staff where edition_id = e.id and role = 'organizer' loop
    perform private.notify(staff, 'entry_joined', p_team, null, e.id);
  end loop;
  return e.slug::text;
end;
$$;

revoke execute on function v2.set_edition_invite_link(uuid, boolean) from public, anon;
revoke execute on function v2.edition_for_invite(text) from public;
revoke execute on function v2.join_edition_by_invite(text, uuid) from public, anon;
grant execute on function v2.set_edition_invite_link(uuid, boolean) to authenticated;
grant execute on function v2.edition_for_invite(text) to anon, authenticated;
grant execute on function v2.join_edition_by_invite(text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 7. Knockout stage after the group stage
-- ---------------------------------------------------------------------
-- generate_bracket now also works for group-stage competitions once
-- every group match is over: p_teams are the qualifiers in seed order.
create or replace function v2.generate_bracket(p_edition uuid, p_teams uuid[])
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int := coalesce(array_length(p_teams, 1), 0);
  size int := 2;
  fmt v2.competition_format;
  i int;
begin
  if not private.is_edition_staff(p_edition, true) then
    raise exception 'Only organisers can draw the bracket' using errcode = '42501';
  end if;
  select format into fmt from v2.competition_editions where id = p_edition;
  if fmt = 'league' then
    raise exception 'Brackets are for knockout and group-stage competitions' using errcode = 'P0001';
  end if;
  if fmt = 'knockout' and exists (select 1 from v2.matches where edition_id = p_edition) then
    raise exception 'This competition already has fixtures. Delete them first.' using errcode = 'P0001';
  end if;
  if fmt = 'groups' then
    if exists (select 1 from v2.matches where edition_id = p_edition and bracket_round is not null) then
      raise exception 'The knockout stage already exists' using errcode = 'P0001';
    end if;
    if exists (select 1 from v2.matches where edition_id = p_edition and bracket_round is null
                 and status not in ('finished', 'cancelled')) then
      raise exception 'Finish every group match first' using errcode = 'P0001';
    end if;
  end if;
  if n < 2 or n > 64 then raise exception 'A bracket needs 2–64 teams' using errcode = '22023'; end if;
  if (select count(distinct t) from unnest(p_teams) t) <> n then
    raise exception 'A team can only be in the bracket once' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_teams) t
             where not exists (select 1 from v2.entries e where e.edition_id = p_edition and e.team_id = t)) then
    raise exception 'Every team must be entered in this competition' using errcode = '23514';
  end if;
  while size < n loop size := size * 2; end loop;

  delete from v2.bracket_seeds where edition_id = p_edition;
  for i in 1 .. n loop
    insert into v2.bracket_seeds (edition_id, team_id, seed) values (p_edition, p_teams[i], i);
  end loop;
  update v2.competition_editions set bracket_size = size where id = p_edition;
  return private.advance_bracket(p_edition);
end;
$$;

-- Bracket matches can't end level in any format.
create or replace function private.validate_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare fmt v2.competition_format;
begin
  if new.kind = 'competition' and (
       not exists (select 1 from v2.entries where edition_id = new.edition_id and team_id = new.home_team_id)
    or not exists (select 1 from v2.entries where edition_id = new.edition_id and team_id = new.away_team_id)
  ) then
    raise exception 'Both teams must be entered in this competition' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and old.locked_at is not null and new.locked_at is not null
     and (new.status <> old.status or new.home_pens is distinct from old.home_pens
          or new.away_pens is distinct from old.away_pens) then
    raise exception 'This result is locked. Ask the organiser to unlock it.' using errcode = 'P0001';
  end if;
  if new.status = 'finished' and (tg_op = 'INSERT' or old.status <> 'finished') then
    select format into fmt from v2.competition_editions where id = new.edition_id;
    if (fmt = 'knockout' or new.bracket_round is not null) and new.home_score = new.away_score
       and (new.home_pens is null or new.home_pens = new.away_pens) then
      raise exception 'A knockout match can’t end level: add the penalty shoot-out score first' using errcode = '23514';
    end if;
    new.finalized_at := now();
  elsif new.status <> 'finished' then
    new.finalized_at := null;
    if new.locked_at is null then new.trust := 'pending'; end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 8. Conclude a tournament
-- ---------------------------------------------------------------------
create or replace function v2.set_edition_concluded(p_edition uuid, p_concluded boolean, p_champion uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_edition_staff(p_edition, true) then
    raise exception 'Only organisers can conclude a tournament' using errcode = '42501';
  end if;
  if p_concluded then
    if p_champion is not null
       and not exists (select 1 from v2.entries where edition_id = p_edition and team_id = p_champion) then
      raise exception 'The champion must be one of the teams in this tournament' using errcode = '23514';
    end if;
    update v2.competition_editions
       set concluded_at = now(), champion_team_id = p_champion
     where id = p_edition;
    delete from v2.edition_invite_links where edition_id = p_edition;
  else
    update v2.competition_editions set concluded_at = null, champion_team_id = null where id = p_edition;
  end if;
end;
$$;
revoke execute on function v2.set_edition_concluded(uuid, boolean, uuid) from public, anon;
grant execute on function v2.set_edition_concluded(uuid, boolean, uuid) to authenticated;
