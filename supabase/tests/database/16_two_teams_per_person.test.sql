-- A person can enter at most 2 teams in one tournament (invite link or request).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000016a01', 'host16@test.local'),
  ('00000000-0000-0000-0000-000000016b01', 'coach16@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;
create temporary table ids (k text primary key, v uuid);
create temporary table codes (k text primary key, v text);
grant all on ids, codes to authenticated;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from ids where k = key $$;
grant execute on function pg_temp.id(text) to authenticated;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000016a01');
select v2.complete_onboarding('host_t16', 'Host', array['coach']::v2.person_role[], '1990-01-01');
select v2.create_competition('Two Cup', '2026', 'league');
insert into ids select 'ed', id from v2.competition_editions;
insert into codes select 'c', v2.set_edition_invite_link(pg_temp.id('ed'), true);
insert into ids select 'ht', (v2.create_team('Host Extra FC')).id;

select pg_temp.login('00000000-0000-0000-0000-000000016b01');
select v2.complete_onboarding('coach_t16', 'Coach', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 't1', (v2.create_team('Sixteen One FC')).id;
insert into ids select 't2', (v2.create_team('Sixteen Two FC')).id;
insert into ids select 't3', (v2.create_team('Sixteen Three FC')).id;

select lives_ok($$ select v2.join_edition_by_invite((select v from codes where k = 'c'), pg_temp.id('t1')) $$,
  'first team joins by link');
select lives_ok($$ select v2.join_edition_by_invite((select v from codes where k = 'c'), pg_temp.id('t2')) $$,
  'a second team joins by link');
select throws_ok($$ select v2.join_edition_by_invite((select v from codes where k = 'c'), pg_temp.id('t3')) $$,
  'P0001', 'You can enter up to 2 teams in one tournament', 'a third is refused');
select throws_ok($$ select v2.request_entry(pg_temp.id('ed'), 'Coach', '+44 7700 900123', pg_temp.id('t3'), null, null) $$,
  'P0001', 'You can enter up to 2 teams in one tournament', 'and so is a request for a third');
select is((select count(*)::int from v2.entries where edition_id = pg_temp.id('ed')), 2, 'only two entries exist');

-- One team entered: a request for another still goes through.
reset role;
delete from v2.entries where team_id = pg_temp.id('t2');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000016b01');
select lives_ok($$ select v2.request_entry(pg_temp.id('ed'), 'Coach', '+44 7700 900123', pg_temp.id('t3'), null, null) $$,
  'with one team in, a request for a second works');

-- Organisers adding teams from Manage are not limited.
select pg_temp.login('00000000-0000-0000-0000-000000016a01');
insert into ids select 'ht2', (v2.create_team('Host Two FC')).id;
insert into ids select 'ht3', (v2.create_team('Host Three FC')).id;
select lives_ok($$ insert into v2.entries (edition_id, team_id)
  select pg_temp.id('ed'), pg_temp.id(k) from (values ('ht'), ('ht2'), ('ht3')) x(k) $$,
  'an organiser can add any number of their own teams');
select is((select count(*)::int from v2.entries where edition_id = pg_temp.id('ed')), 4, 'all of them are in');

select * from finish();
rollback;
