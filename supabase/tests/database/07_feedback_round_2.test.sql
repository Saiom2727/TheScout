-- 0012 feedback round 2: unique team names, on-Scout check, delete friendly,
-- delete team, tournament join requests.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a7', 'alice7@test.local'),
  ('00000000-0000-0000-0000-0000000000b7', 'bob7@test.local'),
  ('00000000-0000-0000-0000-0000000000c7', 'cara7@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;
create temporary table ids (k text primary key, v uuid);
grant all on ids to authenticated;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from ids where k = key $$;
grant execute on function pg_temp.id(text) to authenticated;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000000a7');
select v2.complete_onboarding('alice_f7', 'Alice', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'alice_team', (v2.create_team('Alice Seven FC')).id;
select pg_temp.login('00000000-0000-0000-0000-0000000000b7');
select v2.complete_onboarding('bob_f7', 'Bob', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'bob_team', (v2.create_team('Bob Seven United')).id;
select pg_temp.login('00000000-0000-0000-0000-0000000000c7');
select v2.complete_onboarding('cara_f7', 'Cara', array['player']::v2.person_role[], '1990-01-01');

-- 1. Unique team names -------------------------------------------------------
select throws_ok($$ select v2.create_team('  alice seven fc ') $$, '23505', null,
  'team names are unique, ignoring case and spaces');
select pg_temp.login('00000000-0000-0000-0000-0000000000b7');
select throws_ok($$ update v2.teams set name = 'ALICE SEVEN FC' where id = pg_temp.id('bob_team') $$, '23505', null,
  'renaming to a taken name is refused');
update v2.teams set name = 'Bob Seven Utd' where id = pg_temp.id('bob_team');
select is((select name from v2.teams where id = pg_temp.id('bob_team')), 'Bob Seven Utd', 'a free name is fine');
update v2.teams set name = 'bob seven utd' where id = pg_temp.id('bob_team');
select is((select name from v2.teams where id = pg_temp.id('bob_team')), 'bob seven utd', 'a team can re-case its own name');

-- 2. Friendlies against teams not on The Scout -------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000a7');
insert into ids select 'f_ghost', v2.log_friendly(pg_temp.id('alice_team'), null, 'Ghost Seven XI', true, now() - interval '1 hour', null, 2, 1);
insert into ids select 'ghost', id from v2.teams where name = 'Ghost Seven XI';
select is(v2.team_on_scout(pg_temp.id('ghost')), false, 'a typed-in opponent is not on The Scout');
select is(v2.team_on_scout(pg_temp.id('bob_team')), true, 'a team with an owner is');
select is_empty($$ select 1 from v2.notifications where kind = 'friendly_confirm' and match_id = pg_temp.id('f_ghost') $$,
  'nobody is asked to confirm against a team not on The Scout');
insert into ids select 'f_ghost2', v2.log_friendly(pg_temp.id('alice_team'), null, 'ghost seven xi', false, now() - interval '1 hour', null, 0, 0);
select is((select home_team_id from v2.matches where id = pg_temp.id('f_ghost2')), pg_temp.id('ghost'),
  'typing an existing team''s name reuses that team');
insert into ids select 'f_bob', v2.log_friendly(pg_temp.id('alice_team'), null, 'BOB SEVEN UTD', true, now() - interval '1 hour', null, 1, 0);
select is((select away_team_id from v2.matches where id = pg_temp.id('f_bob')), pg_temp.id('bob_team'),
  '… also when that team is on The Scout');
select pg_temp.login('00000000-0000-0000-0000-0000000000b7');
select isnt_empty($$ select 1 from v2.notifications where kind = 'friendly_confirm' and match_id = pg_temp.id('f_bob') $$,
  '… and its admins are asked to confirm');

-- 3. Deleting a friendly -----------------------------------------------------
select throws_ok($$ select v2.delete_friendly(pg_temp.id('f_ghost')) $$, '42501', null,
  'only the logging team can delete a friendly');
select pg_temp.login('00000000-0000-0000-0000-0000000000a7');
select v2.delete_friendly(pg_temp.id('f_ghost'));
select is_empty($$ select 1 from v2.matches where id = pg_temp.id('f_ghost') $$, 'the logger deletes a friendly');
select is_empty($$ select 1 from v2.match_events where match_id = pg_temp.id('f_ghost') $$, '… with its events');
select isnt_empty($$ select 1 from v2.teams where id = pg_temp.id('ghost') $$,
  'an unclaimed opponent with other matches stays');
select v2.delete_friendly(pg_temp.id('f_ghost2'));
select is_empty($$ select 1 from v2.teams where id = pg_temp.id('ghost') $$,
  'an unclaimed opponent with no matches left is removed');
select pg_temp.login('00000000-0000-0000-0000-0000000000b7');
select v2.respond_friendly(pg_temp.id('f_bob'), true);
select pg_temp.login('00000000-0000-0000-0000-0000000000a7');
select throws_ok($$ select v2.delete_friendly(pg_temp.id('f_bob')) $$, 'P0001', null,
  'a result both teams confirmed cannot be deleted');

-- 4. Deleting a team ---------------------------------------------------------
select throws_ok($$ select v2.delete_team(pg_temp.id('bob_team')) $$, '42501', null, 'only the owner deletes a team');
select throws_ok($$ select v2.delete_team(pg_temp.id('alice_team')) $$, 'P0001', null,
  'a team in another team''s confirmed results stays');
insert into ids select 'solo', (v2.create_team('Solo Seven')).id;
insert into ids select 'solo_org', org_id from v2.teams where id = pg_temp.id('solo');
insert into v2.team_memberships (team_id, display_name) values (pg_temp.id('solo'), 'Sam Solo');
insert into ids select 'f_solo', v2.log_friendly(pg_temp.id('solo'), null, 'Phantom Seven', true, now() - interval '1 hour', null, 3, 3);
select v2.delete_team(pg_temp.id('solo'));
select is_empty($$ select 1 from v2.teams where id = pg_temp.id('solo') $$, 'the owner deletes a team');
select is_empty($$ select 1 from v2.matches where id = pg_temp.id('f_solo') $$, '… with the friendlies it logged');
select is_empty($$ select 1 from v2.teams where name = 'Phantom Seven' $$, '… and the unclaimed opponent');
select is_empty($$ select 1 from v2.organizations where id = pg_temp.id('solo_org') $$, '… and its own organisation');
select lives_ok($$ select v2.create_team('Solo Seven') $$, 'the name is free again');

-- 5. Join requests -----------------------------------------------------------
insert into ids select 'ed', (v2.create_competition('Seven Cup', '2026', 'league')).id;
select pg_temp.login('00000000-0000-0000-0000-0000000000c7');
select throws_ok($$ select v2.request_entry(pg_temp.id('ed'), 'Cara', 'call me', null, 'Cara Seven', null) $$, '22023', null,
  'the phone number is checked');
select throws_ok($$ select v2.request_entry(pg_temp.id('ed'), 'Cara', '+44 7700 900123', null, 'Alice Seven FC', null) $$, '23505', null,
  'a request cannot claim an existing team''s name');
select throws_ok($$ select v2.request_entry(pg_temp.id('ed'), 'Cara', '+44 7700 900123', pg_temp.id('bob_team'), null, null) $$, '42501', null,
  'only a team you manage can be entered');
insert into ids select 'req', v2.request_entry(pg_temp.id('ed'), 'Cara', '+44 7700 900123', null, 'Cara Seven', 'Five-a-side squad');
select throws_ok($$ select v2.request_entry(pg_temp.id('ed'), 'Cara', '+44 7700 900123', null, 'Cara Eight', null) $$, '23505', null,
  'one pending request at a time');
select pg_temp.login('00000000-0000-0000-0000-0000000000b7');
select is_empty($$ select 1 from v2.entry_requests where id = pg_temp.id('req') $$, 'other people cannot see the phone number');
select throws_ok($$ select v2.resolve_entry_request(pg_temp.id('req'), true) $$, '42501', null, 'only organisers answer');
select pg_temp.login('00000000-0000-0000-0000-0000000000a7');
select isnt_empty($$ select 1 from v2.notifications where kind = 'entry_request' and ref_id = pg_temp.id('req') $$,
  'the organiser is notified');
select v2.resolve_entry_request(pg_temp.id('req'), true);
select is((select t.name from v2.entries e join v2.teams t on t.id = e.team_id where e.edition_id = pg_temp.id('ed')),
  'Cara Seven', 'accepting enters a new team with the requested name');
select pg_temp.login('00000000-0000-0000-0000-0000000000c7');
select ok((select private.can_manage_team(team_id) from v2.entry_requests where id = pg_temp.id('req')),
  '… owned by the requester');
select isnt_empty($$ select 1 from v2.notifications where kind = 'entry_request_accepted' and ref_id = pg_temp.id('req') $$,
  '… who is told');

select * from finish();
rollback;
