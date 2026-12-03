-- =====================================================================
-- The Scout V2 · 0006 · Configurable minimum sign-up age (FINAL_PLAN FP-1)
-- =====================================================================
-- India launch is 18+ (DPDP Act 2023: under-18s are children and need
-- verifiable parental consent, which we don't have yet). The age lives in
-- a settings row so it can change per deployment without a code release.
-- =====================================================================

create table if not exists private.app_settings (
  key   text primary key,
  value jsonb not null
);
revoke all on private.app_settings from public, anon, authenticated;

insert into private.app_settings (key, value) values ('min_signup_age', '18')
on conflict (key) do nothing;

create or replace function private.min_signup_age()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value #>> '{}')::int from private.app_settings where key = 'min_signup_age'), 18);
$$;
revoke execute on function private.min_signup_age() from public, anon, authenticated;

-- Public, read-only: lets the onboarding form show the right limit.
create or replace function v2.min_signup_age()
returns int
language sql
stable
security definer
set search_path = ''
as $$ select private.min_signup_age(); $$;
revoke execute on function v2.min_signup_age() from public;
grant execute on function v2.min_signup_age() to anon, authenticated;

-- complete_onboarding: same as 0002, with the age taken from settings.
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
  min_age int := private.min_signup_age();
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
  if p_date_of_birth is null or p_date_of_birth > (current_date - make_interval(years => min_age)) then
    raise exception 'You must be at least % to join The Scout for now', min_age using errcode = '22023';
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
