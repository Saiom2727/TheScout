-- 0017 friendly reminders: the logger nudges the opponent to confirm.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000011a01', 'alice11@test.local'),
  ('00000000-0000-0000-0000-000000011b01', 'bob11@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;
create temporary table ids (k text primary key, v uuid);
grant all on ids to authenticated;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from ids where k = key $$;
grant execute on function pg_temp.id(text) to authenticated;
-- A day passes (now() is fixed inside the test transaction).
create function pg_temp.day_passes(m text) returns void language sql as $$
  update audit.match_log set at = at - interval '25 hours' where match_id = pg_temp.id(m)
$$;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000011a01');
select v2.complete_onboarding('alice_t11', 'Alice', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'alice_team', (v2.create_team('Alice Eleven FC')).id;
select pg_temp.login('00000000-0000-0000-0000-000000011b01');
select v2.complete_onboarding('bob_t11', 'Bob', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'bob_team', (v2.create_team('Bob Eleven United')).id;

select pg_temp.login('00000000-0000-0000-0000-000000011a01');
insert into ids select 'f', v2.log_friendly(pg_temp.id('alice_team'), pg_temp.id('bob_team'),
  null, true, now() - interval '1 hour', null, 2, 1);
select is(v2.friendly_next_reminder(pg_temp.id('f')), now() + interval '24 hours',
  'the logger can remind 24 hours after logging');
select throws_ok($$ select v2.remind_friendly(pg_temp.id('f')) $$, 'P0001', null,
  'no reminder straight after logging (they were just asked)');

reset role;
select pg_temp.day_passes('f');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000011a01');
select is(v2.remind_friendly(pg_temp.id('f')), now() + interval '24 hours', 'a day later the reminder is sent');
select throws_ok($$ select v2.remind_friendly(pg_temp.id('f')) $$, 'P0001', null, '… and only once a day');

select pg_temp.login('00000000-0000-0000-0000-000000011b01');
select is((select count(*)::int from v2.notifications where kind = 'friendly_reminder' and match_id = pg_temp.id('f')),
  1, 'the opponent''s admin gets one reminder notification');
select is(v2.friendly_next_reminder(pg_temp.id('f')), null, 'the opponent has no reminder button');
select throws_ok($$ select v2.remind_friendly(pg_temp.id('f')) $$, '42501', null, 'the opponent can''t send reminders');

select v2.respond_friendly(pg_temp.id('f'), true);
select pg_temp.login('00000000-0000-0000-0000-000000011a01');
reset role;
select pg_temp.day_passes('f');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000011a01');
select is(v2.friendly_next_reminder(pg_temp.id('f')), null, 'nothing to remind once confirmed');
select throws_ok($$ select v2.remind_friendly(pg_temp.id('f')) $$, 'P0001', 'This result was already answered',
  'reminding a confirmed result is refused');

-- Opponent not on The Scout: nobody to remind.
insert into ids select 'u', v2.log_friendly(pg_temp.id('alice_team'), null, 'Nobody Eleven', true, null, null, 1, 0);
reset role;
select pg_temp.day_passes('u');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000011a01');
select throws_ok($$ select v2.remind_friendly(pg_temp.id('u')) $$, 'P0001',
  'Nobody else runs Nobody Eleven on The Scout, so there''s nobody to remind', 'no reminder to a team nobody runs');
select is((select count(*)::int from v2.notifications where kind = 'friendly_reminder'), 0,
  'the logger received no reminders themselves');

select * from finish();
rollback;
