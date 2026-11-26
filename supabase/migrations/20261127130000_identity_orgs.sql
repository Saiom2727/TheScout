-- =====================================================================
-- The Scout V2 · 0002 · Identity, organisations, follows
-- =====================================================================
-- actors              one @handle space for people and organisations (D-02)
-- profiles            a person (1:1 with auth.users)
-- profile_private     owner-only personal data (date of birth, contact)
-- person_roles        global roles; a person can hold several (ACC-3)
-- organizations       clubs, colleges, academies, community teams (ACC-2)
-- organization_members org admins with roles → permissions (ACC-5/6)
-- follows             person → actor
-- Writes that create identities go through RPCs; RLS covers the rest.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type v2.actor_kind as enum ('person', 'organization');
create type v2.person_role as enum ('player', 'coach', 'referee', 'scout', 'fan');
create type v2.org_kind as enum ('club', 'college', 'academy', 'community', 'sponsor', 'league_operator');
create type v2.org_role as enum ('owner', 'admin', 'manager', 'editor', 'scorekeeper');
create type v2.position as enum ('GK', 'DEF', 'MID', 'FWD');

-- ---------------------------------------------------------------------
-- Handle rules (D-16): 3–30 chars of a-z 0-9 _ . ; no leading/trailing dot
-- ---------------------------------------------------------------------
create or replace function private.is_valid_handle(h text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select h ~ '^[a-z0-9_][a-z0-9_.]{1,28}[a-z0-9_]$'
     and h !~ '\.\.'
     and h not in (
       'admin', 'administrator', 'support', 'help', 'scout', 'thescout', 'the_scout', 'official',
       'api', 'auth', 'settings', 'account', 'login', 'logout', 'signup', 'about', 'terms', 'privacy',
       'teams', 'tournaments', 'matches', 'messages', 'discover', 'feed', 'org', 'orgs', 'u', 'me',
       'null', 'undefined', 'root', 'system', 'moderator', 'staff', 'onboarding', 'notifications'
     );
$$;
revoke execute on function private.is_valid_handle(text) from public, anon, authenticated;

create or replace function private.is_hex_color(c text)
returns boolean
language sql
immutable
set search_path = ''
as $$ select c ~ '^#[0-9a-fA-F]{6}$' $$;
revoke execute on function private.is_hex_color(text) from public, anon, authenticated;
-- CHECK constraints run as the writing user, so editors need these two
-- harmless pure functions (they are allow-listed in the guard test).
grant execute on function private.is_valid_handle(text), private.is_hex_color(text) to authenticated;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table v2.actors (
  id            uuid primary key default gen_random_uuid(),
  kind          v2.actor_kind not null,
  handle        extensions.citext not null unique,
  display_name  text not null check (char_length(btrim(display_name)) between 1 and 60),
  bio           text check (char_length(bio) <= 300),
  avatar_color  text not null default '#0c0d10' check (private.is_hex_color(avatar_color)),
  verified_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint actors_handle_format check (private.is_valid_handle(handle::text))
);

create table v2.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  actor_id          uuid not null unique references v2.actors (id) on delete restrict,
  sport             text not null default 'football',
  primary_position  v2.position,
  city              text check (char_length(city) <= 80),
  country           text check (char_length(country) <= 80),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table v2.profile_private (
  profile_id     uuid primary key references v2.profiles (id) on delete cascade,
  date_of_birth  date not null check (date_of_birth > '1900-01-01'),
  contact_email  text check (char_length(contact_email) <= 254),
  updated_at     timestamptz not null default now()
);

create table v2.person_roles (
  profile_id  uuid not null references v2.profiles (id) on delete cascade,
  role        v2.person_role not null,
  primary key (profile_id, role)
);

create table v2.organizations (
  id             uuid primary key default gen_random_uuid(),
  actor_id       uuid not null unique references v2.actors (id) on delete restrict,
  kind           v2.org_kind not null,
  sport          text not null default 'football',
  city           text check (char_length(city) <= 80),
  country        text check (char_length(country) <= 80),
  founded_year   int check (founded_year between 1800 and 2100),
  primary_color  text not null default '#0c0d10' check (private.is_hex_color(primary_color)),
  created_by     uuid references v2.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table v2.organization_members (
  org_id      uuid not null references v2.organizations (id) on delete cascade,
  profile_id  uuid not null references v2.profiles (id) on delete cascade,
  role        v2.org_role not null,
  invited_by  uuid references v2.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (org_id, profile_id)
);
create index organization_members_profile_idx on v2.organization_members (profile_id);

create table v2.follows (
  follower_profile_id  uuid not null references v2.profiles (id) on delete cascade,
  followee_actor_id    uuid not null references v2.actors (id) on delete cascade,
  created_at           timestamptz not null default now(),
  primary key (follower_profile_id, followee_actor_id)
);
create index follows_followee_idx on v2.follows (followee_actor_id);

-- Permission catalogue (TECHNICAL_ARCHITECTURE §5.1)
create table private.org_role_permissions (
  role        v2.org_role not null,
  permission  text not null,
  primary key (role, permission)
);
insert into private.org_role_permissions (role, permission) values
  ('owner', 'org.manage_admins'), ('owner', 'org.edit_profile'), ('owner', 'team.manage_roster'),
  ('owner', 'match.arrange'), ('owner', 'match.score_own'), ('owner', 'content.post_as_org'), ('owner', 'org.delete'),
  ('admin', 'org.manage_admins'), ('admin', 'org.edit_profile'), ('admin', 'team.manage_roster'),
  ('admin', 'match.arrange'), ('admin', 'match.score_own'), ('admin', 'content.post_as_org'),
  ('manager', 'team.manage_roster'), ('manager', 'match.arrange'), ('manager', 'match.score_own'),
  ('manager', 'content.post_as_org'),
  ('editor', 'content.post_as_org'),
  ('scorekeeper', 'match.score_own');

-- updated_at triggers
create trigger actors_updated_at before update on v2.actors for each row execute function private.set_updated_at();
create trigger profiles_updated_at before update on v2.profiles for each row execute function private.set_updated_at();
create trigger profile_private_updated_at before update on v2.profile_private for each row execute function private.set_updated_at();
create trigger organizations_updated_at before update on v2.organizations for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- Permission helpers (used by RLS policies across the schema)
-- ---------------------------------------------------------------------
create or replace function private.my_actor_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select actor_id from v2.profiles where id = (select auth.uid()) $$;

create or replace function private.has_org_permission(p_org uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from v2.organization_members m
    join private.org_role_permissions rp on rp.role = m.role
    where m.org_id = p_org
      and m.profile_id = (select auth.uid())
      and rp.permission = p_permission
  );
$$;

revoke execute on function private.my_actor_id() from public, anon, authenticated;
revoke execute on function private.has_org_permission(uuid, text) from public, anon, authenticated;
grant execute on function private.my_actor_id() to authenticated;
grant execute on function private.has_org_permission(uuid, text) to authenticated;

-- An organisation must always keep at least one owner.
create or replace function private.keep_last_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner')
     and exists (select 1 from v2.organizations where id = old.org_id)
     and not exists (
       select 1 from v2.organization_members
       where org_id = old.org_id and role = 'owner' and profile_id <> old.profile_id
     ) then
    raise exception 'An organisation needs at least one owner' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;
revoke execute on function private.keep_last_owner() from public, anon, authenticated;

create trigger organization_members_keep_owner
  before update or delete on v2.organization_members
  for each row execute function private.keep_last_owner();

-- Generates an unused handle from free text (used for auto-created orgs).
create or replace function private.unique_handle(p_base text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  base text := left(regexp_replace(lower(coalesce(p_base, '')), '[^a-z0-9]+', '_', 'g'), 24);
  candidate text;
begin
  base := btrim(base, '_');
  if char_length(base) < 3 then base := base || '_club'; end if;
  candidate := base;
  while not private.is_valid_handle(candidate)
        or exists (select 1 from v2.actors where handle = candidate::extensions.citext) loop
    candidate := base || '_' || (floor(random() * 9000) + 1000)::int;
  end loop;
  return candidate;
end;
$$;
revoke execute on function private.unique_handle(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------
-- Creates the caller's profile. Minimum age 13 (D-11).
create or replace function v2.complete_onboarding(
  p_handle        text,
  p_display_name  text,
  p_roles         v2.person_role[],
  p_date_of_birth date,
  p_position      v2.position default null,
  p_city          text default null,
  p_country       text default null
)
returns v2.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  h text := lower(btrim(p_handle));
  new_actor uuid;
  result v2.profiles;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from v2.profiles where id = uid) then
    raise exception 'Profile already exists' using errcode = 'P0001';
  end if;
  if not private.is_valid_handle(h) then
    raise exception 'That handle isn''t allowed' using errcode = '22023';
  end if;
  if exists (select 1 from v2.actors where handle = h::extensions.citext) then
    raise exception 'That handle is taken' using errcode = '23505';
  end if;
  if p_date_of_birth is null or p_date_of_birth > (current_date - interval '13 years') then
    raise exception 'You must be at least 13 to join' using errcode = '22023';
  end if;
  if coalesce(array_length(p_roles, 1), 0) = 0 then
    raise exception 'Pick at least one role' using errcode = '22023';
  end if;

  insert into v2.actors (kind, handle, display_name)
  values ('person', h, btrim(p_display_name))
  returning id into new_actor;

  insert into v2.profiles (id, actor_id, primary_position, city, country)
  values (uid, new_actor, p_position, nullif(btrim(p_city), ''), nullif(btrim(p_country), ''))
  returning * into result;

  insert into v2.profile_private (profile_id, date_of_birth) values (uid, p_date_of_birth);
  insert into v2.person_roles (profile_id, role)
  select uid, r from unnest(p_roles) as r on conflict do nothing;

  return result;
end;
$$;

-- Creates an organisation; the caller becomes its owner.
create or replace function v2.create_organization(
  p_handle        text,
  p_name          text,
  p_kind          v2.org_kind,
  p_city          text default null,
  p_country       text default null,
  p_primary_color text default '#0c0d10',
  p_bio           text default null
)
returns v2.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  h text := lower(btrim(p_handle));
  new_actor uuid;
  result v2.organizations;
begin
  if uid is null or not exists (select 1 from v2.profiles where id = uid) then
    raise exception 'Finish setting up your profile first' using errcode = '28000';
  end if;
  if not private.is_valid_handle(h) then
    raise exception 'That handle isn''t allowed' using errcode = '22023';
  end if;
  if exists (select 1 from v2.actors where handle = h::extensions.citext) then
    raise exception 'That handle is taken' using errcode = '23505';
  end if;

  insert into v2.actors (kind, handle, display_name, bio, avatar_color)
  values ('organization', h, btrim(p_name), nullif(btrim(p_bio), ''), coalesce(p_primary_color, '#0c0d10'))
  returning id into new_actor;

  insert into v2.organizations (actor_id, kind, city, country, primary_color, created_by)
  values (new_actor, p_kind, nullif(btrim(p_city), ''), nullif(btrim(p_country), ''),
          coalesce(p_primary_color, '#0c0d10'), uid)
  returning * into result;

  insert into v2.organization_members (org_id, profile_id, role) values (result.id, uid, 'owner');
  return result;
end;
$$;

-- Adds or changes an org member by handle. Only owners may grant 'owner'.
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

  insert into v2.organization_members (org_id, profile_id, role, invited_by)
  values (p_org, target, p_role, (select auth.uid()))
  on conflict (org_id, profile_id) do update set role = excluded.role;
end;
$$;

revoke execute on function v2.complete_onboarding(text, text, v2.person_role[], date, v2.position, text, text) from public, anon;
revoke execute on function v2.create_organization(text, text, v2.org_kind, text, text, text, text) from public, anon;
revoke execute on function v2.set_org_member(uuid, text, v2.org_role) from public, anon;
grant execute on function v2.complete_onboarding(text, text, v2.person_role[], date, v2.position, text, text) to authenticated;
grant execute on function v2.create_organization(text, text, v2.org_kind, text, text, text, text) to authenticated;
grant execute on function v2.set_org_member(uuid, text, v2.org_role) to authenticated;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table v2.actors enable row level security;
alter table v2.profiles enable row level security;
alter table v2.profile_private enable row level security;
alter table v2.person_roles enable row level security;
alter table v2.organizations enable row level security;
alter table v2.organization_members enable row level security;
alter table v2.follows enable row level security;

-- Column-level write limits: identities are created by RPCs only, and
-- handles, kinds and verification can't be edited directly.
revoke insert, update, delete on v2.actors, v2.profiles, v2.organizations, v2.organization_members from authenticated;
grant update (display_name, bio, avatar_color) on v2.actors to authenticated;
grant update (sport, primary_position, city, country) on v2.profiles to authenticated;
grant update (sport, city, country, founded_year, primary_color) on v2.organizations to authenticated;
grant delete on v2.organization_members to authenticated;
revoke all on v2.profile_private from anon;
revoke insert, update, delete on v2.profile_private from authenticated;
-- Date of birth is fixed after onboarding (it drives the under-18 rules).
grant update (contact_email) on v2.profile_private to authenticated;

-- actors
create policy "actors: public read" on v2.actors for select using (true);
create policy "actors: owner edits own person actor or permitted org actor" on v2.actors
  for update to authenticated
  using (
    id = (select private.my_actor_id())
    or exists (
      select 1 from v2.organizations o
      where o.actor_id = actors.id and (select private.has_org_permission(o.id, 'org.edit_profile'))
    )
  );

-- profiles
create policy "profiles: public read" on v2.profiles for select using (true);
create policy "profiles: owner update" on v2.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- profile_private
create policy "profile_private: owner read" on v2.profile_private for select to authenticated
  using (profile_id = (select auth.uid()));
create policy "profile_private: owner update" on v2.profile_private for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

-- person_roles
create policy "person_roles: public read" on v2.person_roles for select using (true);
create policy "person_roles: owner insert" on v2.person_roles for insert to authenticated
  with check (profile_id = (select auth.uid()));
create policy "person_roles: owner delete" on v2.person_roles for delete to authenticated
  using (profile_id = (select auth.uid()));

-- organizations
create policy "organizations: public read" on v2.organizations for select using (true);
create policy "organizations: editors update" on v2.organizations for update to authenticated
  using ((select private.has_org_permission(id, 'org.edit_profile')));

-- organization_members
create policy "organization_members: public read" on v2.organization_members for select using (true);
create policy "organization_members: admins remove, anyone leaves" on v2.organization_members
  for delete to authenticated
  using (
    profile_id = (select auth.uid())
    or (
      (select private.has_org_permission(org_id, 'org.manage_admins'))
      and (role <> 'owner' or exists (
        select 1 from v2.organization_members me
        where me.org_id = organization_members.org_id and me.profile_id = (select auth.uid()) and me.role = 'owner'
      ))
    )
  );

-- follows
create policy "follows: public read" on v2.follows for select using (true);
create policy "follows: follow as yourself, not yourself" on v2.follows for insert to authenticated
  with check (
    follower_profile_id = (select auth.uid())
    and followee_actor_id <> (select private.my_actor_id())
  );
create policy "follows: unfollow own" on v2.follows for delete to authenticated
  using (follower_profile_id = (select auth.uid()));
revoke update on v2.follows from authenticated;
