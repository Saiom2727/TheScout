-- 0016 set_event_player: name the player on an "unknown player" event.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000010a01', 'alice10@test.local'),
  ('00000000-0000-0000-0000-000000010b01', 'bob10@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;
create temporary table ids (k text primary key, v uuid);
grant all on ids to authenticated;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from ids where k = key $$;
grant execute on function pg_temp.id(text) to authenticated;
create function pg_temp.score(m text) returns text language sql as $$
  select home_score || '-' || away_score from v2.matches where id = pg_temp.id(m)
$$;
grant execute on function pg_temp.score(text) to authenticated;
create function pg_temp.unknown(m text, team text) returns int language sql as $$
  select count(*)::int from v2.match_events
   where match_id = pg_temp.id(m) and team_id = pg_temp.id(team) and type = 'goal'
     and membership_id is null and voided_at is null
$$;
grant execute on function pg_temp.unknown(text, text) to authenticated;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000010a01');
select v2.complete_onboarding('alice_t10', 'Alice', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'alice_team', (v2.create_team('Alice Ten FC')).id;
select pg_temp.login('00000000-0000-0000-0000-000000010b01');
select v2.complete_onboarding('bob_t10', 'Bob', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'bob_team', (v2.create_team('Bob Ten United')).id;
insert into v2.team_memberships (team_id, display_name) values (pg_temp.id('bob_team'), 'Bo Rival');
insert into ids select 'bo', id from v2.team_memberships where display_name = 'Bo Rival';

select pg_temp.login('00000000-0000-0000-0000-000000010a01');
insert into v2.team_memberships (team_id, display_name)
values (pg_temp.id('alice_team'), 'Ana Striker'), (pg_temp.id('alice_team'), 'Ali Mid');
insert into ids select 'ana', id from v2.team_memberships where display_name = 'Ana Striker';
insert into ids select 'ali', id from v2.team_memberships where display_name = 'Ali Mid';

-- A finished friendly, 3-1, all goals unknown.
insert into ids select 'f', v2.log_friendly(pg_temp.id('alice_team'), pg_temp.id('bob_team'),
  null, true, now() - interval '2 hours', 'Park', 3, 1);
insert into ids select 'u1', id from v2.match_events
 where match_id = pg_temp.id('f') and team_id = pg_temp.id('alice_team') and voided_at is null
 order by seq desc limit 1; -- not the oldest: the tapped row is the one named

insert into ids select 'n1', v2.set_event_player(pg_temp.id('u1'), pg_temp.id('ana'), pg_temp.id('ali'));
select is(pg_temp.score('f'), '3-1', 'naming an unknown goal keeps the score');
select is(pg_temp.unknown('f', 'alice_team'), 2, '… and leaves one fewer unknown goal');
select isnt((select voided_at from v2.match_events where id = pg_temp.id('u1')), null, '… the tapped one');
select is(
  (select row(membership_id, assist_membership_id, replaces_event, created_at, minute)::text
     from v2.match_events where id = pg_temp.id('n1')),
  (select row(pg_temp.id('ana'), pg_temp.id('ali'), id, created_at, minute)::text
     from v2.match_events where id = pg_temp.id('u1')),
  'the named goal has the scorer and assist, and keeps the unknown goal''s place and minute');

select throws_ok($$ select v2.set_event_player(pg_temp.id('n1'), pg_temp.id('ali')) $$, 'P0001', null,
  'an event that already has a player can''t be renamed this way');
select throws_ok($$ select v2.set_event_player(pg_temp.id('u1'), pg_temp.id('ali')) $$, 'P0001', null,
  'a voided event can''t be named');

insert into ids select 'u2', id from v2.match_events
 where match_id = pg_temp.id('f') and team_id = pg_temp.id('alice_team') and voided_at is null
   and membership_id is null limit 1;
select throws_ok($$ select v2.set_event_player(pg_temp.id('u2'), pg_temp.id('bo')) $$, '23514', null,
  'the player must be on that team''s roster');
select throws_ok($$ select v2.set_event_player(pg_temp.id('u2'), pg_temp.id('ana'), pg_temp.id('ana')) $$,
  '22023', null, 'a player can''t assist their own goal');
select throws_ok($$ select v2.set_event_player(pg_temp.id('u2'), null) $$, '22023', null, 'a player is required');

select pg_temp.login('00000000-0000-0000-0000-000000010b01');
select throws_ok($$ select v2.set_event_player(pg_temp.id('u2'), pg_temp.id('ana')) $$, '42501', null,
  'the opponent (not the logger) can''t name players');

select pg_temp.login('00000000-0000-0000-0000-000000010a01');
select v2.void_event(pg_temp.id('n1'));
select is(pg_temp.score('f') || ' / ' || pg_temp.unknown('f', 'alice_team'), '3-1 / 3',
  'removing the named goal brings the unknown goal back');

-- While live: same, no extra goal.
insert into ids select 'g', v2.log_friendly(pg_temp.id('alice_team'), pg_temp.id('bob_team'), null, true, null, null, 0, 0);
update v2.matches set status = 'live' where id = pg_temp.id('g');
insert into ids select 'lu', v2.log_event(pg_temp.id('g'), pg_temp.id('alice_team'), 'goal', null, null, 10);
select v2.set_event_player(pg_temp.id('lu'), pg_temp.id('ana'));
select is(pg_temp.score('g'), '1-0', 'while live, naming the scorer doesn''t add a goal');

-- Cards with an unknown player: name them; no assist.
insert into ids select 'yc', v2.log_event(pg_temp.id('g'), pg_temp.id('alice_team'), 'yellow_card', null, null, 20);
select throws_ok($$ select v2.set_event_player(pg_temp.id('yc'), pg_temp.id('ana'), pg_temp.id('ali')) $$,
  '22023', null, 'no assist on a card');
insert into ids select 'yn', v2.set_event_player(pg_temp.id('yc'), pg_temp.id('ali'));
select is((select membership_id from v2.match_events where id = pg_temp.id('yn')),
  pg_temp.id('ali'), 'a card''s unknown player can be named too');

select * from finish();
rollback;
