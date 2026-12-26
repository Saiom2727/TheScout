-- =====================================================================
-- The Scout V2 · At most 2 teams per person in one tournament
-- =====================================================================
-- A person can enter up to 2 of the teams they manage in the same
-- tournament through the invite link or an "ask to join" request.
-- Organisers adding teams from Manage, and teams an organiser invites,
-- are not limited. Replaces join_edition_by_invite and request_entry
-- with the same bodies plus the check.
-- =====================================================================

-- How many teams in this tournament the signed-in user manages.
create or replace function private.my_teams_in_edition(p_edition uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from v2.entries e
   where e.edition_id = p_edition and private.can_manage_team(e.team_id);
$$;
revoke execute on function private.my_teams_in_edition(uuid) from public, anon, authenticated;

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
  if not e.registration_open then
    raise exception 'Registration for this tournament is closed' using errcode = 'P0001';
  end if;
  if not private.can_manage_team(p_team) then
    raise exception 'You can only enter teams you manage' using errcode = '42501';
  end if;
  if not private.is_edition_staff(e.id, false) and private.my_teams_in_edition(e.id) >= 2 then
    raise exception 'You can enter up to 2 teams in one tournament' using errcode = 'P0001';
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
  if private.my_teams_in_edition(p_edition) >= 2 then
    raise exception 'You can enter up to 2 teams in one tournament' using errcode = 'P0001';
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
