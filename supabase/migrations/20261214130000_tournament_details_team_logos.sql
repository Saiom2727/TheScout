-- =====================================================================
-- The Scout V2 · 0014 · Tournament card details, team logos
-- =====================================================================
-- * competition_editions: team_size (5-a-side, 6-a-side… 3–11),
--   registration_open (organisers open/close entries; closed = no join
--   requests and no joining by invite link), start_time (local kick-off
--   time of the first day, shown with starts_on).
-- * teams.logo_path: team picture in the public bucket v2-avatars, inside
--   the uploader's own folder ("<auth uid>/team-<timestamp>.webp"), set by
--   the team's managers.
-- Additive only.
-- =====================================================================

alter table v2.competition_editions
  add column if not exists team_size smallint check (team_size between 3 and 11),
  add column if not exists registration_open boolean not null default true,
  add column if not exists start_time time;
grant update (team_size, registration_open, start_time) on v2.competition_editions to authenticated;

alter table v2.teams add column if not exists logo_path text
  check (logo_path is null or logo_path ~ '^[0-9a-f-]{36}/team-[0-9]{10,16}\.(webp|jpg|png)$');
grant update (logo_path) on v2.teams to authenticated;

-- A team picture must be one the person setting it uploaded.
create or replace function private.check_team_logo_path()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.logo_path is distinct from old.logo_path and new.logo_path is not null
     and split_part(new.logo_path, '/', 1) <> coalesce((select auth.uid())::text, '') then
    raise exception 'You can only use a picture you uploaded' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_team_logo_path() from public, anon, authenticated;
drop trigger if exists teams_check_logo_path on v2.teams;
create trigger teams_check_logo_path before update of logo_path on v2.teams
  for each row execute function private.check_team_logo_path();

-- Closed registration: no new join requests, no joining by invite link.
-- (Organisers can still add teams themselves from Manage.)
create or replace function private.registration_must_be_open()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select registration_open from v2.competition_editions where id = new.edition_id) then
    raise exception 'Registration for this tournament is closed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.registration_must_be_open() from public, anon, authenticated;
drop trigger if exists entry_requests_registration_open on v2.entry_requests;
create trigger entry_requests_registration_open before insert on v2.entry_requests
  for each row execute function private.registration_must_be_open();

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
