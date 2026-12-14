-- =====================================================================
-- The Scout V2 · 0015 · Bug round 1
-- =====================================================================
-- Fixes from the 2026-12-15 bug sweep:
--   DB-1  An admin can no longer change an owner's role (to admin,
--         scorekeeper, …) through grant_team_access or set_org_member.
--         Only another owner can. Removing owners was already owner-only.
--   DB-2  After full time, a red card with no minute no longer blocks
--         filling in that player's goals and assists. On a finished match
--         a sending-off only blocks an event when both minutes are known
--         and the card came first (Player of the Match and a second
--         sending-off still count as "after"). Live matches are unchanged.
--   DB-3  Cancelling a team invite marks it 'declined', not 'removed', so
--         the person no longer shows as a former player. Existing
--         cancelled invites are moved over too (see the data fix below).
--   DB-4  A team manager can't put a person (a row linked to a profile)
--         back on, or onto, the roster by setting status = 'active'
--         directly. Accepting an invite, approving a claim, adding and
--         re-adding name-only spots and removing players still work.
--   DB-5  A tournament invite can't be accepted once the tournament is
--         concluded (declining still works).
--   DB-6  A disputed friendly can be resubmitted by the logging team's
--         owners, admins and managers, not only by the person who logged
--         it (same rule as deleting or locking it).
-- =====================================================================

-- ---------------------------------------------------------------- DB-1

-- Adds or changes an org member by handle. Only owners may grant 'owner',
-- or change the role of someone who is already an owner.
create or replace function v2.set_org_member(p_org uuid, p_handle text, p_role v2.org_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  if not private.has_org_permission(p_org, 'org.manage_admins') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_role = 'owner' and not exists (
    select 1 from v2.organization_members
    where org_id = p_org and profile_id = (select auth.uid()) and role = 'owner'
  ) then
    raise exception 'Only owners can add owners' using errcode = '42501';
  end if;

  select p.id into target
  from v2.profiles p join v2.actors a on a.id = p.actor_id
  where a.handle = lower(btrim(p_handle))::extensions.citext;
  if target is null then raise exception 'No person with that handle' using errcode = 'P0002'; end if;

  -- An owner's role is changed only by another owner.
  if exists (
    select 1 from v2.organization_members
    where org_id = p_org and profile_id = target and role = 'owner'
  ) and not exists (
    select 1 from v2.organization_members
    where org_id = p_org and profile_id = (select auth.uid()) and role = 'owner'
  ) then
    raise exception 'Only an owner can change another owner''s role' using errcode = '42501';
  end if;

  insert into v2.organization_members (org_id, profile_id, role, invited_by)
  values (p_org, target, p_role, (select auth.uid()))
  on conflict (org_id, profile_id) do update set role = excluded.role;
end;
$$;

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

  -- An owner's role is changed only by another owner.
  if caller_role is distinct from 'owner' and exists (
    select 1 from v2.organization_members where org_id = org and profile_id = target and role = 'owner'
  ) then
    raise exception 'Only an owner can change another owner''s role' using errcode = '42501';
  end if;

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

-- ---------------------------------------------------------------- DB-2

-- Same as 0013, except the "already sent off?" check: on a finished match
-- (details filled in after full time) a sending-off only blocks an event
-- when both minutes are known and the card came first. A red card with no
-- minute then doesn't stop that player's goals and assists being filled in.
-- Player of the Match and a second sending-off still count as "after".
create or replace function private.validate_match_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m v2.matches;
  ed v2.competition_editions;
  mem v2.team_memberships;
  ast v2.team_memberships;
  max_minute int;
  p uuid;
  pname text;
  clash v2.match_events;
begin
  -- Lock the match: events on one match are written one at a time, so the
  -- cached score and the checks below always see the other scorer's events.
  select * into m from v2.matches where id = new.match_id for no key update;
  if m.locked_at is not null then
    raise exception 'This result is locked. Ask the organiser to unlock it.' using errcode = 'P0001';
  end if;
  if m.edition_id is not null then
    select * into ed from v2.competition_editions where id = m.edition_id;
    if ed.concluded_at is not null then
      raise exception 'This tournament is concluded. Re-open it to change results.' using errcode = 'P0001';
    end if;
  end if;
  -- Voiding (undo) needs nothing else.
  if tg_op = 'UPDATE' and new.voided_at is not null then
    return new;
  end if;

  if m.status not in ('live', 'finished') then
    raise exception 'Start the match (set it live) before logging events' using errcode = 'P0001';
  end if;
  if new.team_id not in (m.home_team_id, m.away_team_id) then
    raise exception 'That team is not playing in this match' using errcode = '23514';
  end if;

  if new.membership_id is not null then
    select * into mem from v2.team_memberships where id = new.membership_id;
    if not found or mem.team_id <> new.team_id or mem.role <> 'player' then
      raise exception 'That player is not on this team''s roster' using errcode = '23514';
    end if;
    if mem.status <> 'active' and (tg_op = 'INSERT' or new.membership_id is distinct from old.membership_id) then
      raise exception '% is not an active player on this team''s roster', mem.display_name using errcode = '23514';
    end if;
  end if;
  if new.assist_membership_id is not null then
    select * into ast from v2.team_memberships where id = new.assist_membership_id;
    if not found or ast.team_id <> new.team_id or ast.role <> 'player' then
      raise exception 'The assisting player is not on this team''s roster' using errcode = '23514';
    end if;
    if ast.status <> 'active'
       and (tg_op = 'INSERT' or new.assist_membership_id is distinct from old.assist_membership_id) then
      raise exception '% is not an active player on this team''s roster', ast.display_name using errcode = '23514';
    end if;
  end if;

  -- Tournament matches: no minute past full time (+ extra time in knockouts)
  -- plus 15 minutes of stoppage time.
  if new.minute is not null and ed.id is not null then
    max_minute := least(150, ed.match_minutes + 15
      + case when m.bracket_round is not null or ed.format = 'knockout' then ed.match_minutes / 3 else 0 end);
    if new.minute > max_minute then
      raise exception 'Minute % is after the end of this match (latest %′)', new.minute, max_minute
        using errcode = '22023';
    end if;
  end if;

  -- Each player named in the event: discipline and the other side.
  foreach p in array array_remove(array[new.membership_id, new.assist_membership_id], null) loop
    select display_name into pname from v2.team_memberships where id = p;

    -- Same person on the other side of this match?
    if exists (
      select 1 from v2.match_events e
        join v2.team_memberships t on t.id in (e.membership_id, e.assist_membership_id)
       where e.match_id = new.match_id and e.voided_at is null and e.id <> new.id and e.team_id <> new.team_id
         and t.profile_id is not null
         and t.profile_id = (select profile_id from v2.team_memberships where id = p)
    ) then
      raise exception '% already plays for the other team in this match', pname using errcode = '23514';
    end if;

    -- Already sent off before this event? While live, an unknown minute
    -- counts as "before". After full time only known minutes decide, except
    -- for Player of the Match and a second sending-off.
    select * into clash from v2.match_events e
     where e.match_id = new.match_id and e.voided_at is null and e.id <> new.id
       and e.membership_id = p and e.type in ('red_card', 'second_yellow')
       and case
             when m.status = 'finished' and new.type not in ('motm', 'red_card', 'second_yellow')
               then e.minute is not null and new.minute is not null and e.minute <= new.minute
             else e.minute is null or new.minute is null or e.minute <= new.minute
           end
     order by e.seq limit 1;
    if found then
      raise exception '% was sent off%, so can''t be part of this', pname,
        coalesce(' at ' || clash.minute || '′', '') using errcode = '23514';
    end if;
  end loop;

  if new.type = 'motm' and exists (
    select 1 from v2.match_events e
     where e.match_id = new.match_id and e.type = 'motm' and e.voided_at is null and e.id <> new.id
  ) then
    raise exception 'Player of the match is already chosen. Undo it first.' using errcode = 'P0001';
  end if;

  if new.membership_id is not null then
    -- A sending-off can't come before that player's later events.
    if new.type in ('red_card', 'second_yellow') then
      select * into clash from v2.match_events e
       where e.match_id = new.match_id and e.voided_at is null and e.id <> new.id
         and new.membership_id in (e.membership_id, e.assist_membership_id)
         and (e.type = 'motm' or (e.minute is not null and new.minute is not null and e.minute > new.minute))
       order by e.seq limit 1;
      if found then
        raise exception '% has a later event in this match (%), so can''t be sent off at that point',
          pname, replace(clash.type::text, '_', ' ') || coalesce(' at ' || clash.minute || '′', '')
          using errcode = '23514';
      end if;
    end if;
    if new.type = 'yellow_card' and exists (
      select 1 from v2.match_events e
       where e.match_id = new.match_id and e.voided_at is null and e.id <> new.id
         and e.membership_id = new.membership_id and e.type = 'yellow_card'
    ) then
      raise exception '% is already booked: log a second yellow instead', pname using errcode = '23514';
    end if;
    if new.type = 'second_yellow' and not exists (
      select 1 from v2.match_events e
       where e.match_id = new.match_id and e.voided_at is null and e.id <> new.id
         and e.membership_id = new.membership_id and e.type = 'yellow_card'
         and (e.minute is null or new.minute is null or e.minute <= new.minute)
    ) then
      raise exception 'A second yellow needs a first yellow for % earlier in the match', pname using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- DB-3

-- Admins withdraw a pending invite. It ends as 'declined' (never joined),
-- not 'removed' (a former player).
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
  update v2.team_memberships set status = 'declined' where id = p_membership;
  delete from v2.notifications where kind = 'team_invite' and ref_id = p_membership;
end;
$$;

-- Data fix: invites cancelled before this migration. A linked row that was
-- ever active gets an end date when it is removed (stamp_membership_end), and
-- an invite answered by the person gets decided_by. So a 'removed' row with a
-- profile, no end date, no decision and no match events never joined the
-- team: it is a cancelled invite.
update v2.team_memberships t
   set status = 'declined'
 where t.status = 'removed'
   and t.profile_id is not null
   and t.ended_on is null
   and t.decided_by is null
   and not exists (
     select 1 from v2.match_events e where t.id in (e.membership_id, e.assist_membership_id)
   );

-- ---------------------------------------------------------------- DB-4

-- Only the person themselves puts a linked row on the roster (accepting an
-- invite, or a claim the manager approves). Managers editing the roster
-- through the API can't set such a row to 'active'. This function is not
-- security definer on purpose: current_user is 'authenticated' only for a
-- direct API write; the security-definer flows (respond_team_invite, …) run
-- as the function owner and are not affected.
create or replace function private.guard_membership_activation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated'
     and new.status = 'active' and old.status <> 'active'
     and new.profile_id is not null then
    raise exception '% has to accept an invite to join the roster', new.display_name using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_membership_activation() from public, anon, authenticated;
drop trigger if exists team_memberships_guard_activation on v2.team_memberships;
create trigger team_memberships_guard_activation before update of status on v2.team_memberships
  for each row execute function private.guard_membership_activation();

-- ---------------------------------------------------------------- DB-5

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
  -- A concluded tournament takes no new teams (declining is still fine).
  if p_accept and exists (
    select 1 from v2.competition_editions where id = i.edition_id and concluded_at is not null
  ) then
    raise exception 'This tournament is concluded, so it can''t take new teams' using errcode = 'P0001';
  end if;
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

-- ---------------------------------------------------------------- DB-6

-- The logging team fixes a disputed result and asks again: the person who
-- logged it, or the logging team's admins (as for delete_friendly / lock_match).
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
  if not found or m.kind <> 'friendly'
     or not (coalesce(m.created_by = (select auth.uid()), false)
             or (m.logged_by_team is not null and private.can_manage_team(m.logged_by_team))) then
    raise exception 'Only the team that logged it can resubmit' using errcode = '42501';
  end if;
  if m.trust <> 'disputed' then raise exception 'Only disputed results can be resubmitted' using errcode = 'P0001'; end if;
  update v2.matches set trust = 'pending' where id = p_match;
  opp := case when m.logged_by_team = m.home_team_id then m.away_team_id else m.home_team_id end;
  perform private.notify_team_admins(opp, 'friendly_confirm', p_match);
  insert into audit.match_log (match_id, action, actor_id) values (p_match, 'friendly_resubmitted', (select auth.uid()));
end;
$$;
