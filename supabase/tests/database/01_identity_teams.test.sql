-- Identity, organisations, teams, roster claims: behaviour + RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- Test users: A = organiser, B = stranger/player, C = 15-year-old
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local');

create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;

-- ---------- onboarding ----------
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select lives_ok($$ select v2.complete_onboarding('alex', 'Alex Host', array['player','coach']::v2.person_role[], '1995-05-05') $$,
  'A completes onboarding with two roles');
select is((select count(*)::int from v2.person_roles where profile_id = '00000000-0000-0000-0000-00000000000a'), 2,
  'a person can hold several roles');
select throws_ok($$ select v2.complete_onboarding('alex2', 'Again', array['fan']::v2.person_role[], '1995-05-05') $$,
  'P0001', 'Profile already exists', 'cannot onboard twice');
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select throws_ok($$ select v2.complete_onboarding('ALEX', 'Clash', array['player']::v2.person_role[], '1990-01-01') $$,
  '23505', 'That handle is taken', 'handles are case-insensitive and unique');
select throws_ok($$ select v2.complete_onboarding('admin', 'Nope', array['player']::v2.person_role[], '1990-01-01') $$,
  '22023', 'That handle isn''t allowed', 'reserved handles are rejected');
select throws_ok($$ select v2.complete_onboarding('.bad', 'Nope', array['player']::v2.person_role[], '1990-01-01') $$,
  '22023', 'That handle isn''t allowed', 'malformed handles are rejected');
select throws_ok($$ select v2.complete_onboarding('kiddo', 'Kid', array['player']::v2.person_role[], current_date - 3650) $$,
  '22023', 'You must be at least 18 to join The Scout for now', 'under-age sign-ups are blocked (default 18+)');
select lives_ok($$ select v2.complete_onboarding('bea', 'Bea Player', array['player']::v2.person_role[], '2000-02-02') $$,
  'B completes onboarding');
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000000c');
set local role authenticated;
select throws_ok($$ select v2.complete_onboarding('cam', 'Cam Junior', array['player']::v2.person_role[], current_date - 5500) $$,
  '22023', null, 'a 15-year-old is blocked while the minimum age is 18');
reset role;
update private.app_settings set value = '13' where key = 'min_signup_age';
select pg_temp.login('00000000-0000-0000-0000-00000000000c');
set local role authenticated;
select lives_ok($$ select v2.complete_onboarding('cam', 'Cam Junior', array['player']::v2.person_role[], current_date - 5500) $$,
  'with the minimum set to 13, a 15-year-old can join');
reset role;

-- ---------- profile privacy & column limits ----------
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
set local role authenticated;
update v2.actors set display_name = 'Hacked' where handle = 'alex';
select is((select display_name from v2.actors where handle = 'alex'), 'Alex Host', 'B cannot rename A');
update v2.actors set display_name = 'Bea B.' where handle = 'bea';
select is((select display_name from v2.actors where handle = 'bea'), 'Bea B.', 'B can rename themselves');
select throws_ok($$ update v2.actors set handle = 'beatrix' where handle = 'bea' $$, '42501', null,
  'handles cannot be changed directly');
select throws_ok($$ update v2.actors set verified_at = now() where handle = 'bea' $$, '42501', null,
  'users cannot verify themselves');
select is((select count(*)::int from v2.profile_private), 1, 'B sees only their own private row');
select throws_ok($$ update v2.profile_private set date_of_birth = '1980-01-01' $$, '42501', null,
  'date of birth is fixed after onboarding');
reset role;

set local role anon;
select throws_ok($$ select * from v2.profile_private $$, '42501', null, 'anon cannot read private profile data');
select is((select count(*)::int from v2.actors), 3, 'anon can read public actors');
reset role;

-- ---------- organisations ----------
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select lives_ok($$ select v2.create_organization('riverside_fc', 'Riverside FC', 'club') $$, 'A creates a club');
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select throws_ok($$ select v2.set_org_member((select o.id from v2.organizations o join v2.actors a on a.id = o.actor_id where a.handle = 'riverside_fc'), 'bea', 'admin') $$,
  '42501', 'Not allowed', 'a stranger cannot make themselves an admin');
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select lives_ok($$ select v2.set_org_member((select o.id from v2.organizations o join v2.actors a on a.id = o.actor_id where a.handle = 'riverside_fc'), 'bea', 'editor') $$,
  'owner adds B as editor');
select throws_ok($$ delete from v2.organization_members where profile_id = '00000000-0000-0000-0000-00000000000a' $$,
  'P0001', 'An organisation needs at least one owner', 'the last owner cannot leave');
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select throws_ok($$ select v2.create_team('Riverside U18', null, '#2563eb', (select o.id from v2.organizations o join v2.actors a on a.id = o.actor_id where a.handle = 'riverside_fc')) $$,
  '42501', null, 'an editor cannot add teams (no team.manage_roster)');
reset role;

-- ---------- teams & roster ----------
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select lives_ok($$ select v2.create_team('Riverside First XI', 'RFC', '#2563eb', (select o.id from v2.organizations o join v2.actors a on a.id = o.actor_id where a.handle = 'riverside_fc'), 'club') $$,
  'owner adds a team to the club');
select lives_ok($$ select v2.create_team('Sunday Strollers', 'SUN', '#16a34a') $$,
  'a team without an org gets its own community org');
select is((select o.kind::text from v2.teams t join v2.organizations o on o.id = t.org_id where t.name = 'Sunday Strollers'), 'community',
  'auto-created org is a community org');
select lives_ok($$ insert into v2.team_memberships (team_id, display_name, jersey_number, position)
                   values ((select id from v2.teams where name = 'Riverside First XI'), 'Bea Player', 9, 'FWD') $$,
  'manager adds an unlinked roster spot');
select throws_ok($$ insert into v2.team_memberships (team_id, display_name, profile_id)
                   values ((select id from v2.teams where name = 'Riverside First XI'), 'Sneaky', '00000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'managers cannot link a person directly (claims only)');
select throws_ok($$ insert into v2.team_memberships (team_id, display_name, jersey_number)
                   values ((select id from v2.teams where name = 'Riverside First XI'), 'Clash', 9) $$,
  '23505', null, 'shirt numbers are unique among active players');
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select throws_ok($$ insert into v2.team_memberships (team_id, display_name)
                   values ((select id from v2.teams where name = 'Riverside First XI'), 'Intruder') $$,
  '42501', null, 'non-managers cannot add roster spots');
select lives_ok($$ select v2.request_roster_claim((select id from v2.team_memberships where display_name = 'Bea Player')) $$,
  'B claims the spot');
select throws_ok($$ select v2.resolve_roster_claim((select id from v2.team_memberships where display_name = 'Bea Player'), true) $$,
  '42501', 'Not allowed', 'B cannot approve their own claim');
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000000c');
set local role authenticated;
select throws_ok($$ select v2.request_roster_claim((select id from v2.team_memberships where display_name = 'Bea Player')) $$,
  'P0001', null, 'a second claim on the same spot is rejected');
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select lives_ok($$ select v2.resolve_roster_claim((select id from v2.team_memberships where display_name = 'Bea Player'), true) $$,
  'manager approves the claim');
select is((select profile_id from v2.team_memberships where display_name = 'Bea Player'), '00000000-0000-0000-0000-00000000000b'::uuid,
  'the spot is now linked to B');
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select lives_ok($$ select v2.leave_team((select id from v2.team_memberships where display_name = 'Bea Player')) $$, 'B leaves the team');
select is((select status::text || ':' || (ended_on = current_date)::text from v2.team_memberships where display_name = 'Bea Player'),
  'left:true', 'leaving keeps the row, with status and end date (history kept)');
reset role;

select * from finish();
rollback;
