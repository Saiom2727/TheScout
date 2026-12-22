-- 0020/0021 team and tournament design: managers set a second colour and pattern, others can't.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000014a01', 'owner14@test.local'),
  ('00000000-0000-0000-0000-000000014c01', 'stranger14@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000014c01');
select v2.complete_onboarding('stranger_t14', 'Stranger', array['player']::v2.person_role[], '1990-01-01');
select pg_temp.login('00000000-0000-0000-0000-000000014a01');
select v2.complete_onboarding('owner_t14', 'Owner', array['player']::v2.person_role[], '1990-01-01');
select v2.create_team('Kit Design T14');
select v2.create_competition('Design Cup T14', '2026');
create function pg_temp.cup() returns text language sql as $$
  select e.kit_pattern from v2.competition_editions e join v2.competitions c on c.id = e.competition_id where c.name = 'Design Cup T14'
$$;

select is((select kit_pattern from v2.teams where name = 'Kit Design T14'), 'plain', 'a new team is plain');
select is((select secondary_color from v2.teams where name = 'Kit Design T14'), '#ffffff', 'with a white second colour');
select lives_ok(
  $$ update v2.teams set secondary_color = '#b42318', kit_pattern = 'stripes' where name = 'Kit Design T14' $$,
  'a manager can set the design');
select is((select kit_pattern from v2.teams where name = 'Kit Design T14'), 'stripes', 'and it is saved');
select throws_ok(
  $$ update v2.teams set kit_pattern = 'zebra' where name = 'Kit Design T14' $$, '23514', null, 'unknown patterns are refused');
select throws_ok(
  $$ update v2.teams set secondary_color = 'red' where name = 'Kit Design T14' $$, '23514', null, 'bad colours are refused');

select is(pg_temp.cup(), 'plain', 'a new tournament is plain');
update v2.competition_editions set secondary_color = '#b42318', kit_pattern = 'sash' where kit_pattern = 'plain' and competition_id in (select id from v2.competitions where name = 'Design Cup T14');
select is(pg_temp.cup(), 'sash', 'its organiser can set the design');
select throws_ok(
  $$ update v2.competition_editions set kit_pattern = 'zebra' where competition_id in (select id from v2.competitions where name = 'Design Cup T14') $$,
  '23514', null, 'unknown tournament patterns are refused');

select pg_temp.login('00000000-0000-0000-0000-000000014c01');
update v2.competition_editions set kit_pattern = 'hoops' where competition_id in (select id from v2.competitions where name = 'Design Cup T14');
select is(pg_temp.cup(), 'sash', 'a stranger can''t change the tournament');
update v2.teams set kit_pattern = 'hoops' where name = 'Kit Design T14';
select is((select kit_pattern from v2.teams where name = 'Kit Design T14'), 'stripes', 'a stranger changes nothing');

reset role;
set local role anon;
select throws_ok(
  $$ update v2.teams set kit_pattern = 'hoops' $$, '42501', null, 'signed-out visitors can''t update');

select * from finish();
rollback;
