-- =====================================================================
-- The Scout V2 · 0009 · Phase 2: notifications, invites, friendlies
-- =====================================================================
-- * v2.notifications: per-recipient inbox, written only by the server
--   functions below. Recipients read their own rows and mark them read.
-- * Team invites by @handle: a team_memberships row with status
--   'invited' and profile_id set; the invitee accepts or declines.
--   Re-inviting after a decline creates a new row.
-- * Competition entry invites: organisers invite teams they don't
--   manage; that team's admins accept (the entry is created) or decline.
-- * Friendlies: one side logs a finished result (pending). The other
--   side's admins confirm (confirmed + locked) or dispute with a reason;
--   the logger can fix the score and resubmit. A name-only opponent gets
--   an unclaimed team (an organisation with no members), so the logger
--   can never confirm their own result.
-- * Roster claims: no second pending claim on the same team, no claim
--   on a team you're already on (F2); team admins are notified.
-- Additive only; no data is changed.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------
create table if not exists v2.notifications (
  id            uuid primary key default gen_random_uuid(),
  recipient_id  uuid not null references v2.profiles (id) on delete cascade,
  kind          text not null check (kind in (
                  'team_invite', 'team_invite_accepted', 'team_invite_declined',
                  'claim_request', 'claim_approved', 'claim_rejected',
                  'entry_invite', 'entry_invite_accepted', 'entry_invite_declined',
                  'friendly_confirm', 'friendly_confirmed', 'friendly_disputed')),
  actor_id      uuid references v2.profiles (id) on delete set null,
  team_id       uuid references v2.teams (id) on delete cascade,
  match_id      uuid references v2.matches (id) on delete cascade,
  edition_id    uuid references v2.competition_editions (id) on delete cascade,
  ref_id        uuid,
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists notifications_recipient_idx on v2.notifications (recipient_id, created_at desc);
create index if not exists notifications_unread_idx on v2.notifications (recipient_id) where read_at is null;

alter table v2.notifications enable row level security;
revoke all on v2.notifications from anon, authenticated;
grant select on v2.notifications to authenticated;
grant update (read_at) on v2.notifications to authenticated;
create policy "notifications: own read" on v2.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy "notifications: own mark read" on v2.notifications for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'v2' and tablename = 'notifications') then
    alter publication supabase_realtime add table v2.notifications;
  end if;
end $$;

-- Profiles that can manage a team's roster (its organisation's admins).
create or replace function private.team_admin_ids(p_team uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct m.profile_id
  from v2.teams t
  join v2.organization_members m on m.org_id = t.org_id
  join private.org_role_permissions rp on rp.role = m.role and rp.permission = 'team.manage_roster'
  where t.id = p_team;
$$;
revoke execute on function private.team_admin_ids(uuid) from public, anon, authenticated;

-- Insert one notification; never notifies the person who acted.
create or replace function private.notify(
  p_recipient uuid, p_kind text,
  p_team uuid default null, p_match uuid default null, p_edition uuid default null, p_ref uuid default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into v2.notifications (recipient_id, kind, actor_id, team_id, match_id, edition_id, ref_id)
  select p_recipient, p_kind, (select auth.uid()), p_team, p_match, p_edition, p_ref
  where p_recipient is not null and p_recipient is distinct from (select auth.uid());
$$;
revoke execute on function private.notify(uuid, text, uuid, uuid, uuid, uuid) from public, anon, authenticated;

create or replace function private.notify_team_admins(
  p_team uuid, p_kind text, p_match uuid default null, p_edition uuid default null, p_ref uuid default null)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.notify(a, p_kind, p_team, p_match, p_edition, p_ref) from private.team_admin_ids(p_team) a;
$$;
revoke execute on function private.notify_team_admins(uuid, text, uuid, uuid, uuid) from public, anon, authenticated;

create or replace function v2.mark_notifications_read()
returns void
language sql
security definer
set search_path = ''
as $$
  update v2.notifications set read_at = now()
   where recipient_id = (select auth.uid()) and read_at is null;
$$;
revoke execute on function v2.mark_notifications_read() from public, anon;
grant execute on function v2.mark_notifications_read() to authenticated;

-- ---------------------------------------------------------------------
-- Team invites by @handle
-- ---------------------------------------------------------------------
create or replace function v2.invite_to_team(
  p_team uuid, p_handle text, p_role v2.membership_role default 'player', p_jersey int default null)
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
  insert into v2.team_memberships (team_id, profile_id, display_name, role, jersey_number, status)
  values (p_team, invitee, name, p_role, case when p_role = 'player' then p_jersey end, 'invited')
  returning id into new_id;
  perform private.notify(invitee, 'team_invite', p_team, null, null, new_id);
  return new_id;
end;
$$;

create or replace function v2.respond_team_invite(p_membership uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare m v2.team_memberships;
begin
  select * into m from v2.team_memberships where id = p_membership;
  if not found or m.profile_id is distinct from (select auth.uid()) or m.status <> 'invited' then
    raise exception 'This invite is no longer open' using errcode = 'P0001';
  end if;
  if p_accept and m.jersey_number is not null and exists (
    select 1 from v2.team_memberships where team_id = m.team_id and role = 'player'
      and status = 'active' and jersey_number = m.jersey_number) then
    update v2.team_memberships set jersey_number = null where id = p_membership; -- number taken meanwhile
  end if;
  update v2.team_memberships
     set status = case when p_accept then 'active' else 'declined' end::v2.membership_status,
         started_on = current_date, decided_by = (select auth.uid())
   where id = p_membership;
  perform private.notify_team_admins(m.team_id,
    case when p_accept then 'team_invite_accepted' else 'team_invite_declined' end, null, null, p_membership);
end;
$$;

-- Admins withdraw a pending invite.
create or replace function v2.cancel_team_invite(p_membership uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare m v2.team_memberships;
begin
  select * into m from v2.team_memberships where id = p_membership;
  if not found or not private.can_manage_team(m.team_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if m.status <> 'invited' then raise exception 'This invite is no longer open' using errcode = 'P0001'; end if;
  update v2.team_memberships set status = 'removed' where id = p_membership;
  delete from v2.notifications where kind = 'team_invite' and ref_id = p_membership;
end;
$$;

-- Roster claims: conflict check (F2) + notify admins.
create or replace function v2.request_roster_claim(p_membership uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  team uuid;
begin
  if uid is null or not exists (select 1 from v2.profiles where id = uid) then
    raise exception 'Finish setting up your profile first' using errcode = '28000';
  end if;
  select team_id into team from v2.team_memberships where id = p_membership;
  if exists (select 1 from v2.team_memberships
             where team_id = team and role = 'player' and status = 'active'
               and (profile_id = uid or claim_profile_id = uid)) then
    raise exception 'You are already linked to, or claiming, a spot on this team' using errcode = 'P0001';
  end if;
  update v2.team_memberships
     set claim_profile_id = uid
   where id = p_membership and status = 'active' and profile_id is null and claim_profile_id is null;
  if not found then
    raise exception 'This spot is already linked or has a pending claim' using errcode = 'P0001';
  end if;
  perform private.notify_team_admins(team, 'claim_request', null, null, p_membership);
end;
$$;

create or replace function v2.resolve_roster_claim(p_membership uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare m v2.team_memberships;
begin
  select * into m from v2.team_memberships where id = p_membership;
  if not found or not private.can_manage_team(m.team_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if m.claim_profile_id is null then
    raise exception 'No pending claim' using errcode = 'P0001';
  end if;
  update v2.team_memberships
     set profile_id = case when p_approve then claim_profile_id else profile_id end,
         claim_profile_id = null,
         decided_by = (select auth.uid())
   where id = p_membership;
  perform private.notify(m.claim_profile_id, case when p_approve then 'claim_approved' else 'claim_rejected' end,
                         m.team_id, null, null, p_membership);
end;
$$;

-- ---------------------------------------------------------------------
-- Competition entry invites (teams the organiser doesn't manage)
-- ---------------------------------------------------------------------
create table if not exists v2.entry_invites (
  id           uuid primary key default gen_random_uuid(),
  edition_id   uuid not null references v2.competition_editions (id) on delete cascade,
  team_id      uuid not null references v2.teams (id) on delete cascade,
  group_label  text check (group_label ~ '^[A-Z0-9]{1,4}$'),
  status       text not null default 'invited' check (status in ('invited', 'accepted', 'declined', 'cancelled')),
  invited_by   uuid references v2.profiles (id) on delete set null,
  decided_by   uuid references v2.profiles (id) on delete set null,
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);
create unique index if not exists entry_invites_open_uq on v2.entry_invites (edition_id, team_id) where status = 'invited';
alter table v2.entry_invites enable row level security;
revoke all on v2.entry_invites from anon, authenticated;
grant select on v2.entry_invites to authenticated;
create policy "entry_invites: organisers and team admins read" on v2.entry_invites for select to authenticated
  using ((select private.is_edition_staff(edition_id)) or (select private.can_manage_team(team_id)));

create or replace function v2.invite_team_to_edition(p_edition uuid, p_team uuid, p_group text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  grp text := nullif(upper(btrim(p_group)), '');
  new_id uuid;
begin
  if not private.is_edition_staff(p_edition, true) then
    raise exception 'Only organisers can invite teams' using errcode = '42501';
  end if;
  if exists (select 1 from v2.entries where edition_id = p_edition and team_id = p_team) then
    raise exception 'That team is already entered' using errcode = '23505';
  end if;
  if exists (select 1 from v2.entry_invites where edition_id = p_edition and team_id = p_team and status = 'invited') then
    raise exception 'That team already has an open invite' using errcode = '23505';
  end if;
  if grp is null and (select format from v2.competition_editions where id = p_edition) = 'groups' then
    raise exception 'Pick a group for this team' using errcode = '23514';
  end if;
  insert into v2.entry_invites (edition_id, team_id, group_label, invited_by)
  values (p_edition, p_team, grp, (select auth.uid()))
  returning id into new_id;
  perform private.notify_team_admins(p_team, 'entry_invite', null, p_edition, new_id);
  return new_id;
end;
$$;

create or replace function v2.respond_entry_invite(p_invite uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare i v2.entry_invites;
begin
  select * into i from v2.entry_invites where id = p_invite;
  if not found or not private.can_manage_team(i.team_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if i.status <> 'invited' then raise exception 'This invite is no longer open' using errcode = 'P0001'; end if;
  update v2.entry_invites
     set status = case when p_accept then 'accepted' else 'declined' end,
         decided_by = (select auth.uid()), decided_at = now()
   where id = p_invite;
  if p_accept then
    insert into v2.entries (edition_id, team_id, group_label)
    values (i.edition_id, i.team_id, i.group_label) on conflict do nothing;
  end if;
  perform private.notify(i.invited_by, case when p_accept then 'entry_invite_accepted' else 'entry_invite_declined' end,
                         i.team_id, null, i.edition_id, p_invite);
end;
$$;

create or replace function v2.cancel_entry_invite(p_invite uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare i v2.entry_invites;
begin
  select * into i from v2.entry_invites where id = p_invite;
  if not found or not private.is_edition_staff(i.edition_id, true) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update v2.entry_invites set status = 'cancelled', decided_by = (select auth.uid()), decided_at = now()
   where id = p_invite and status = 'invited';
  delete from v2.notifications where kind = 'entry_invite' and ref_id = p_invite;
end;
$$;

-- ---------------------------------------------------------------------
-- Friendlies: log → pending → confirm / dispute
-- ---------------------------------------------------------------------
alter table v2.matches
  add column if not exists logged_by_team uuid references v2.teams (id) on delete set null,
  add column if not exists dispute_reason text check (char_length(dispute_reason) <= 280);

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

  perform private.notify_team_admins(opp, 'friendly_confirm', mid);
  insert into audit.match_log (match_id, action, actor_id) values (mid, 'friendly_logged', uid);
  return mid;
end;
$$;

-- Opponent admins confirm (locks it) or dispute (with a reason).
create or replace function v2.respond_friendly(p_match uuid, p_confirm boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m v2.matches;
  opp uuid;
begin
  select * into m from v2.matches where id = p_match;
  if not found or m.kind <> 'friendly' or m.logged_by_team is null then
    raise exception 'Not a logged friendly' using errcode = 'P0001';
  end if;
  opp := case when m.logged_by_team = m.home_team_id then m.away_team_id else m.home_team_id end;
  if not private.can_manage_team(opp) or m.created_by = (select auth.uid()) then
    raise exception 'Only the opponent''s admins can confirm this result' using errcode = '42501';
  end if;
  if m.trust <> 'pending' then raise exception 'This result was already answered' using errcode = 'P0001'; end if;
  if not p_confirm and char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Say what''s wrong with the result' using errcode = '22023';
  end if;
  if p_confirm then
    update v2.matches set trust = 'confirmed', locked_at = now(), locked_by = (select auth.uid()), dispute_reason = null
     where id = p_match;
  else
    update v2.matches set trust = 'disputed', dispute_reason = left(btrim(p_reason), 280) where id = p_match;
  end if;
  perform private.notify(m.created_by, case when p_confirm then 'friendly_confirmed' else 'friendly_disputed' end,
                         m.logged_by_team, p_match);
  insert into audit.match_log (match_id, action, actor_id)
  values (p_match, case when p_confirm then 'friendly_confirmed' else 'friendly_disputed' end, (select auth.uid()));
end;
$$;

-- Logger fixes a disputed result and asks again.
create or replace function v2.resubmit_friendly(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m v2.matches;
  opp uuid;
begin
  select * into m from v2.matches where id = p_match;
  if not found or m.kind <> 'friendly' or m.created_by is distinct from (select auth.uid()) then
    raise exception 'Only the person who logged it can resubmit' using errcode = '42501';
  end if;
  if m.trust <> 'disputed' then raise exception 'Only disputed results can be resubmitted' using errcode = 'P0001'; end if;
  update v2.matches set trust = 'pending' where id = p_match;
  opp := case when m.logged_by_team = m.home_team_id then m.away_team_id else m.home_team_id end;
  perform private.notify_team_admins(opp, 'friendly_confirm', p_match);
  insert into audit.match_log (match_id, action, actor_id) values (p_match, 'friendly_resubmitted', (select auth.uid()));
end;
$$;

-- ---------------------------------------------------------------------
-- Execute grants
-- ---------------------------------------------------------------------
revoke execute on function v2.invite_to_team(uuid, text, v2.membership_role, int) from public, anon;
revoke execute on function v2.respond_team_invite(uuid, boolean) from public, anon;
revoke execute on function v2.cancel_team_invite(uuid) from public, anon;
revoke execute on function v2.request_roster_claim(uuid) from public, anon;
revoke execute on function v2.resolve_roster_claim(uuid, boolean) from public, anon;
revoke execute on function v2.invite_team_to_edition(uuid, uuid, text) from public, anon;
revoke execute on function v2.respond_entry_invite(uuid, boolean) from public, anon;
revoke execute on function v2.cancel_entry_invite(uuid) from public, anon;
revoke execute on function v2.log_friendly(uuid, uuid, text, boolean, timestamptz, text, int, int, text) from public, anon;
revoke execute on function v2.respond_friendly(uuid, boolean, text) from public, anon;
revoke execute on function v2.resubmit_friendly(uuid) from public, anon;
grant execute on function v2.invite_to_team(uuid, text, v2.membership_role, int) to authenticated;
grant execute on function v2.respond_team_invite(uuid, boolean) to authenticated;
grant execute on function v2.cancel_team_invite(uuid) to authenticated;
grant execute on function v2.request_roster_claim(uuid) to authenticated;
grant execute on function v2.resolve_roster_claim(uuid, boolean) to authenticated;
grant execute on function v2.invite_team_to_edition(uuid, uuid, text) to authenticated;
grant execute on function v2.respond_entry_invite(uuid, boolean) to authenticated;
grant execute on function v2.cancel_entry_invite(uuid) to authenticated;
grant execute on function v2.log_friendly(uuid, uuid, text, boolean, timestamptz, text, int, int, text) to authenticated;
grant execute on function v2.respond_friendly(uuid, boolean, text) to authenticated;
grant execute on function v2.resubmit_friendly(uuid) to authenticated;
