-- =====================================================================
-- The Scout V2 · 0003 · Teams, roster spots, claims
-- =====================================================================
-- teams             owned by an organisation (D-01). Creating a team
--                   without an org auto-creates a 'community' org.
-- team_memberships  one row per person per role (player/coach/staff).
--                   profile_id NULL = roster spot for someone without an
--                   account; they claim it, an admin approves (TEAM-5).
--                   Rows are never deleted: leaving sets status + date
--                   so match history survives (TEAM-8/9).
-- =====================================================================

create type v2.team_kind as enum ('club', 'college', 'community', 'pickup');
create type v2.membership_role as enum ('player', 'coach', 'staff');
create type v2.membership_status as enum ('invited', 'requested', 'active', 'declined', 'left', 'removed');

create table v2.teams (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references v2.organizations (id) on delete restrict,
  slug           extensions.citext not null unique check (slug::text ~ '^[a-z0-9-]{3,60}$'),
  name           text not null check (char_length(btrim(name)) between 2 and 60),
  short_name     text check (short_name ~ '^[A-Z0-9]{1,4}$'),
  kind           v2.team_kind not null default 'community',
  sport          text not null default 'football',
  age_group      text check (char_length(age_group) <= 20),
  city           text check (char_length(city) <= 80),
  primary_color  text not null default '#0c0d10' check (private.is_hex_color(primary_color)),
  created_by     uuid references v2.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index teams_org_idx on v2.teams (org_id);

create table v2.team_memberships (
  id                uuid primary key default gen_random_uuid(),
  team_id           uuid not null references v2.teams (id) on delete restrict,
  profile_id        uuid references v2.profiles (id) on delete set null,
  display_name      text not null check (char_length(btrim(display_name)) between 1 and 60),
  role              v2.membership_role not null default 'player',
  staff_title       text check (char_length(staff_title) <= 40),
  jersey_number     int check (jersey_number between 0 and 99),
  position          v2.position,
  is_captain        boolean not null default false,
  status            v2.membership_status not null default 'active',
  started_on        date not null default current_date,
  ended_on          date,
  claim_profile_id  uuid references v2.profiles (id) on delete set null,
  decided_by        uuid references v2.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (ended_on is null or ended_on >= started_on)
);
create index team_memberships_team_idx on v2.team_memberships (team_id, status);
create index team_memberships_profile_idx on v2.team_memberships (profile_id);
create unique index team_memberships_one_live_role
  on v2.team_memberships (team_id, profile_id, role)
  where profile_id is not null and status in ('invited', 'requested', 'active');
create unique index team_memberships_unique_shirt
  on v2.team_memberships (team_id, jersey_number)
  where role = 'player' and status = 'active' and jersey_number is not null;

create trigger teams_updated_at before update on v2.teams for each row execute function private.set_updated_at();
create trigger team_memberships_updated_at before update on v2.team_memberships for each row execute function private.set_updated_at();

-- Leaving/removal stamps the end date.
create or replace function private.stamp_membership_end()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('left', 'removed') and old.status = 'active' and new.ended_on is null then
    new.ended_on := current_date;
  end if;
  return new;
end;
$$;
revoke execute on function private.stamp_membership_end() from public, anon, authenticated;
create trigger team_memberships_stamp_end before update on v2.team_memberships
  for each row execute function private.stamp_membership_end();

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function private.can_manage_team(p_team uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from v2.teams t
    where t.id = p_team and private.has_org_permission(t.org_id, 'team.manage_roster')
  );
$$;
revoke execute on function private.can_manage_team(uuid) from public, anon, authenticated;
grant execute on function private.can_manage_team(uuid) to authenticated;

create or replace function private.unique_slug(p_base text, p_table text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  base text := btrim(left(regexp_replace(lower(coalesce(p_base, '')), '[^a-z0-9]+', '-', 'g'), 48), '-');
  candidate text;
  taken boolean;
begin
  if char_length(base) < 3 then base := base || '-fc'; end if;
  base := btrim(base, '-');
  candidate := base;
  loop
    execute format('select exists (select 1 from v2.%I where slug = $1::extensions.citext)', p_table)
      into taken using candidate;
    exit when not taken and candidate ~ '^[a-z0-9-]{3,60}$';
    candidate := base || '-' || substr(md5(random()::text), 1, 4);
  end loop;
  return candidate;
end;
$$;
revoke execute on function private.unique_slug(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------
create or replace function v2.create_team(
  p_name          text,
  p_short_name    text default null,
  p_primary_color text default '#0c0d10',
  p_org_id        uuid default null,
  p_kind          v2.team_kind default 'community',
  p_city          text default null,
  p_age_group     text default null
)
returns v2.teams
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  org uuid := p_org_id;
  new_actor uuid;
  result v2.teams;
begin
  if uid is null or not exists (select 1 from v2.profiles where id = uid) then
    raise exception 'Finish setting up your profile first' using errcode = '28000';
  end if;

  if org is null then
    -- Community team: create a small org to own it, owned by the caller.
    insert into v2.actors (kind, handle, display_name, avatar_color)
    values ('organization', private.unique_handle(p_name), btrim(p_name), coalesce(p_primary_color, '#0c0d10'))
    returning id into new_actor;
    insert into v2.organizations (actor_id, kind, city, primary_color, created_by)
    values (new_actor, 'community', nullif(btrim(p_city), ''), coalesce(p_primary_color, '#0c0d10'), uid)
    returning id into org;
    insert into v2.organization_members (org_id, profile_id, role) values (org, uid, 'owner');
  elsif not private.has_org_permission(org, 'team.manage_roster') then
    raise exception 'You can''t add teams to that organisation' using errcode = '42501';
  end if;

  insert into v2.teams (org_id, slug, name, short_name, kind, city, age_group, primary_color, created_by)
  values (org, private.unique_slug(p_name, 'teams'), btrim(p_name), nullif(upper(btrim(p_short_name)), ''),
          coalesce(p_kind, 'community'), nullif(btrim(p_city), ''), nullif(btrim(p_age_group), ''),
          coalesce(p_primary_color, '#0c0d10'), uid)
  returning * into result;
  return result;
end;
$$;

create or replace function v2.request_roster_claim(p_membership uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null or not exists (select 1 from v2.profiles where id = uid) then
    raise exception 'Finish setting up your profile first' using errcode = '28000';
  end if;
  update v2.team_memberships
     set claim_profile_id = uid
   where id = p_membership and status = 'active' and profile_id is null and claim_profile_id is null;
  if not found then
    raise exception 'This spot is already linked or has a pending claim' using errcode = 'P0001';
  end if;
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
end;
$$;

create or replace function v2.leave_team(p_membership uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update v2.team_memberships set status = 'left'
   where id = p_membership and profile_id = (select auth.uid()) and status = 'active';
  if not found then raise exception 'Not your active membership' using errcode = '42501'; end if;
end;
$$;

revoke execute on function v2.create_team(text, text, text, uuid, v2.team_kind, text, text) from public, anon;
revoke execute on function v2.request_roster_claim(uuid) from public, anon;
revoke execute on function v2.resolve_roster_claim(uuid, boolean) from public, anon;
revoke execute on function v2.leave_team(uuid) from public, anon;
grant execute on function v2.create_team(text, text, text, uuid, v2.team_kind, text, text) to authenticated;
grant execute on function v2.request_roster_claim(uuid) to authenticated;
grant execute on function v2.resolve_roster_claim(uuid, boolean) to authenticated;
grant execute on function v2.leave_team(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table v2.teams enable row level security;
alter table v2.team_memberships enable row level security;

revoke insert, update, delete on v2.teams, v2.team_memberships from authenticated;
grant update (name, short_name, kind, age_group, city, primary_color) on v2.teams to authenticated;
-- Managers add unlinked spots; linking a person happens only via claims.
grant insert (team_id, display_name, role, staff_title, jersey_number, position, is_captain) on v2.team_memberships to authenticated;
grant update (display_name, role, staff_title, jersey_number, position, is_captain, status) on v2.team_memberships to authenticated;

create policy "teams: public read" on v2.teams for select using (true);
create policy "teams: managers update" on v2.teams for update to authenticated
  using ((select private.can_manage_team(id)));

create policy "team_memberships: public read" on v2.team_memberships for select using (true);
create policy "team_memberships: managers add spots" on v2.team_memberships for insert to authenticated
  with check ((select private.can_manage_team(team_id)) and profile_id is null and status = 'active');
create policy "team_memberships: managers update" on v2.team_memberships for update to authenticated
  using ((select private.can_manage_team(team_id)))
  with check ((select private.can_manage_team(team_id)) and status in ('active', 'removed'));
