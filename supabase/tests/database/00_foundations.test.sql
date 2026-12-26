-- Foundations: schemas, privileges, shared helpers.
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

select has_schema('v2', 'schema v2 exists');
select has_schema('private', 'schema private exists');
select has_schema('audit', 'schema audit exists');
select has_extension('extensions', 'citext', 'citext is installed');

-- Privileges
select ok(has_schema_privilege('anon', 'v2', 'usage'), 'anon can use schema v2');
select ok(not has_schema_privilege('anon', 'audit', 'usage'), 'anon cannot use schema audit');
select ok(not has_schema_privilege('authenticated', 'audit', 'usage'), 'authenticated cannot use schema audit');
select ok(
  not has_function_privilege('authenticated', 'private.set_updated_at()', 'execute'),
  'API roles cannot call private.set_updated_at() directly'
);

-- Guard: no function in `private` may be executable by API roles unless it is
-- listed here on purpose (helpers used inside RLS policies will be).
select is_empty(
  $$
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and (has_function_privilege('anon', p.oid, 'execute')
           or has_function_privilege('authenticated', p.oid, 'execute'))
      and p.oid::regprocedure::text not in (
        -- Allow-list: helpers that RLS policies or CHECK constraints call as
        -- the signed-in user. Each must be security-definer-safe or pure.
        'private.is_valid_handle(text)',
        'private.is_hex_color(text)',
        'private.my_actor_id()',
        'private.has_org_permission(uuid,text)',
        'private.can_manage_team(uuid)',
        'private.is_edition_staff(uuid,boolean)',
        'private.can_score_match(uuid)',
        'private.can_manage_match(uuid)',
        'private.can_post_as(uuid)',
        'private.is_conversation_member(uuid)',
        'private.can_add_match_photo(uuid)',
        'private.can_moderate_match_photos(uuid)',
        'private.match_photo_path_match(text)',
        'private.can_add_edition_photo(uuid)',
        'private.can_moderate_edition_photos(uuid)',
        'private.edition_photo_path_edition(text)'
      )
  $$,
  'no private function is executable by anon/authenticated unless allow-listed'
);
select is_empty(
  $$
    select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and has_function_privilege('anon', p.oid, 'execute')
  $$,
  'anon cannot execute any private function'
);

-- Health RPC
set local role anon;
select is((v2.health() ->> 'ok')::boolean, true, 'anon can call v2.health()');
select is(v2.health() ->> 'schema', 'v2', 'v2.health() reports schema v2');
reset role;

-- set_updated_at trigger behaviour
create temporary table t_updated (id int primary key, note text, updated_at timestamptz not null default '2000-01-01');
create trigger t_updated_set before update on t_updated for each row execute function private.set_updated_at();
insert into t_updated (id, note) values (1, 'a');
select is(updated_at, '2000-01-01'::timestamptz, 'insert keeps the default updated_at') from t_updated;
update t_updated set note = 'b' where id = 1;
select ok(updated_at > '2000-01-01'::timestamptz, 'update bumps updated_at') from t_updated;

select * from finish();
rollback;
