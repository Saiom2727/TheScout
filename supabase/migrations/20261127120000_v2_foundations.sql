-- =====================================================================
-- The Scout V2 · 0001 · Foundations
-- =====================================================================
-- Schemas
--   v2       App tables and RPCs. Exposed through the Data API.
--            (While V2 shares the prototype's Supabase project, the
--            prototype owns `public`; see docs/v2/OPEN_DECISIONS.md D-21.)
--   private  Internal helpers used by RLS policies and triggers.
--            NOT exposed through the Data API.
--   audit    Append-only history tables. NOT exposed.
--
-- Conventions (docs/v2/TECHNICAL_ARCHITECTURE.md §4)
--   * Every table enables RLS in the migration that creates it.
--   * Functions in `private` are not executable by API roles unless a
--     migration grants it explicitly.
-- =====================================================================

create extension if not exists citext with schema extensions;

create schema if not exists v2;
create schema if not exists private;
create schema if not exists audit;

comment on schema v2 is 'The Scout V2 application schema (exposed via the Data API).';
comment on schema private is 'The Scout V2 internal helpers (not exposed).';
comment on schema audit is 'The Scout V2 append-only history (not exposed).';

-- ---------------------------------------------------------------------
-- Schema privileges
-- ---------------------------------------------------------------------
grant usage on schema v2 to anon, authenticated, service_role;

-- Policies run as the calling role, so API roles need USAGE on `private`
-- to evaluate helper functions. EXECUTE is still granted per function.
grant usage on schema private to anon, authenticated, service_role;
revoke all on schema audit from public;
grant usage on schema audit to service_role;

-- ---------------------------------------------------------------------
-- Default privileges for objects created by later migrations.
-- Table privileges only open the door; RLS policies decide row access.
-- ---------------------------------------------------------------------
alter default privileges in schema v2
  grant select on tables to anon;
alter default privileges in schema v2
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema v2
  grant all on tables to service_role;
alter default privileges in schema v2
  grant usage, select on sequences to authenticated, service_role;

-- NOTE: Postgres grants EXECUTE on new functions to PUBLIC, and a per-schema
-- ALTER DEFAULT PRIVILEGES cannot remove that global default. Every function
-- in `private` must therefore revoke it explicitly. The pgTAP guard test
-- (supabase/tests/database/00_foundations.test.sql) fails if one doesn't.

-- ---------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- ---------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function private.set_updated_at() is
  'BEFORE UPDATE trigger: sets updated_at = now(). Attach to every mutable table.';

revoke execute on function private.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Health check: lets the app verify the v2 schema is reachable
-- through the Data API (e.g. that it is listed in Exposed schemas).
-- ---------------------------------------------------------------------
create or replace function v2.health()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('ok', true, 'schema', 'v2', 'migration', '20261127120000');
$$;

comment on function v2.health() is 'Returns {ok, schema, migration}. Safe for anonymous callers.';

revoke execute on function v2.health() from public;
grant execute on function v2.health() to anon, authenticated, service_role;
