-- 0015 bug round 1 (DB-1 … DB-6): each bug is refused now, and the
-- legitimate path next to it still works.
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000009a1', 'br_alice@test.local'),
  ('00000000-0000-0000-0000-0000000009b1', 'br_bob@test.local'),
  ('00000000-0000-0000-0000-0000000009c1', 'br_cara@test.local'),
  ('00000000-0000-0000-0000-0000000009d1', 'br_dan@test.local'),
  ('00000000-0000-0000-0000-0000000009e1', 'br_eve@test.local'),
  ('00000000-0000-0000-0000-0000000009f1', 'br_finn@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
create temporary table ids (k text primary key, v uuid);
grant all on ids to authenticated;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from ids where k = key $$;
create function pg_temp.ev(p_match text, p_team text, p_type text, p_player text default null,
                           p_assist text default null, p_minute int default null) returns uuid
language sql as $$
  select v2.log_event(pg_temp.id(p_match), pg_temp.id(p_team), p_type, pg_temp.id(p_player),
                      pg_temp.id(p_assist), p_minute);
$$;
create function pg_temp.status(key text) returns text language sql as $$
  select status::text from v2.team_memberships where id = pg_temp.id(key)
$$;
create function pg_temp.org_role(p_org text, p_user uuid) returns text language sql as $$
  select role::text from v2.organization_members where org_id = pg_temp.id(p_org) and profile_id = p_user
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- Setup: everyone onboards. Alice runs "BR Home" (and "BR Second"), Finn
-- runs "BR Finn FC", Dan runs "BR Dan FC".
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000009b1');
select v2.complete_onboarding('br_bob', 'Bob BR', array['coach']::v2.person_role[], '1990-01-01');
select pg_temp.login('00000000-0000-0000-0000-0000000009c1');
select v2.complete_onboarding('br_cara', 'Cara BR', array['player']::v2.person_role[], '1995-01-01');
select pg_temp.login('00000000-0000-0000-0000-0000000009e1');
select v2.complete_onboarding('br_eve', 'Eve BR', array['player']::v2.person_role[], '1995-01-01');
select pg_temp.login('00000000-0000-0000-0000-0000000009f1');
select v2.complete_onboarding('br_finn', 'Finn BR', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'finn_team', (v2.create_team('BR Finn FC')).id;
select pg_temp.login('00000000-0000-0000-0000-0000000009d1');
select v2.complete_onboarding('br_dan', 'Dan BR', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'dan_team', (v2.create_team('BR Dan FC')).id;
select pg_temp.login('00000000-0000-0000-0000-0000000009a1');
select v2.complete_onboarding('br_alice', 'Alice BR', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'home', (v2.create_team('BR Home FC')).id;
insert into ids select 'home_org', (select org_id from v2.teams where id = pg_temp.id('home'));
insert into ids select 'second', (v2.create_team('BR Second FC')).id;

-- DB-1. Only an owner changes an owner's role ----------------------------
select v2.grant_team_access(pg_temp.id('home'), 'br_bob', 'admin');
select v2.grant_team_access(pg_temp.id('home'), 'br_dan', 'owner');
select pg_temp.login('00000000-0000-0000-0000-0000000009b1'); -- Bob, admin
select throws_ok($$ select v2.grant_team_access(pg_temp.id('home'), 'br_dan', 'admin') $$, '42501',
  'Only an owner can change another owner''s role', 'DB-1 an admin can''t demote an owner (grant_team_access)');
select throws_ok($$ select v2.set_org_member(pg_temp.id('home_org'), 'br_dan', 'scorekeeper') $$, '42501',
  'Only an owner can change another owner''s role', 'DB-1 … nor through set_org_member');
select is(pg_temp.org_role('home_org', '00000000-0000-0000-0000-0000000009d1'), 'owner', 'DB-1 Dan is still an owner');
select lives_ok($$ select v2.grant_team_access(pg_temp.id('home'), 'br_eve', 'manager') $$,
  'DB-1 an admin still gives access to others');
select lives_ok($$ select v2.set_org_member(pg_temp.id('home_org'), 'br_eve', 'scorekeeper') $$,
  'DB-1 … and changes a non-owner''s role');
select pg_temp.login('00000000-0000-0000-0000-0000000009a1'); -- Alice, owner
select lives_ok($$ select v2.grant_team_access(pg_temp.id('home'), 'br_dan', 'admin') $$,
  'DB-1 an owner can still change another owner''s role');
select is(pg_temp.org_role('home_org', '00000000-0000-0000-0000-0000000009d1'), 'admin', 'DB-1 Dan is now an admin');

-- DB-2. A red card with no minute, after full time ------------------------
with x as (insert into v2.team_memberships (team_id, display_name, jersey_number) values (pg_temp.id('home'), 'Xav', 9) returning id) insert into ids select 'x', id from x;
with x as (insert into v2.team_memberships (team_id, display_name, jersey_number) values (pg_temp.id('home'), 'Yan', 7) returning id) insert into ids select 'y', id from x;
with x as (insert into v2.team_memberships (team_id, display_name, jersey_number) values (pg_temp.id('home'), 'Zed', 4) returning id) insert into ids select 'z', id from x;
with x as (insert into v2.team_memberships (team_id, display_name, jersey_number) values (pg_temp.id('home'), 'Walt', 5) returning id) insert into ids select 'w', id from x;
insert into ids select 'f_red', v2.log_friendly(pg_temp.id('home'), null, 'BR Ghost XI', true,
  now() - interval '1 hour', null, 2, 0);
select pg_temp.ev('f_red', 'home', 'red_card', 'x');
select lives_ok($$ select pg_temp.ev('f_red', 'home', 'goal', 'x', null, 10) $$,
  'DB-2 after full time, a red card with no minute doesn''t block that player''s goal');
select lives_ok($$ select pg_temp.ev('f_red', 'home', 'goal', 'y', 'x', 20) $$,
  'DB-2 … nor their assist');
select is((select home_score || '-' || away_score from v2.matches where id = pg_temp.id('f_red')), '2-0',
  'DB-2 the goals filled in the unknown ones (score unchanged)');
select throws_ok($$ select pg_temp.ev('f_red', 'home', 'motm', 'x') $$, '23514', null,
  'DB-2 a sent-off player still can''t be Player of the Match');
select throws_ok($$ select pg_temp.ev('f_red', 'home', 'red_card', 'x', null, 80) $$, '23514', null,
  'DB-2 … nor be sent off twice');
select pg_temp.ev('f_red', 'home', 'red_card', 'z', null, 30);
select throws_ok($$ select pg_temp.ev('f_red', 'home', 'goal', 'z', null, 40) $$, '23514', null,
  'DB-2 after full time, a goal after a timed red card is still refused');
select throws_ok($$ select pg_temp.ev('f_red', 'home', 'goal', 'y', 'z', 50) $$, '23514', null,
  'DB-2 … and so is an assist');
select lives_ok($$ select pg_temp.ev('f_red', 'home', 'goal', 'z', null, 25) $$,
  'DB-2 a goal before the timed red card is fine');
-- While the match is live, an unknown minute still counts as "before".
insert into ids select 'league', (v2.create_competition('BR League', '2026', 'league')).id;
insert into v2.entries (edition_id, team_id) values
  (pg_temp.id('league'), pg_temp.id('home')), (pg_temp.id('league'), pg_temp.id('second'));
with x as (insert into v2.matches (kind, edition_id, home_team_id, away_team_id, kickoff_at)
  values ('competition', pg_temp.id('league'), pg_temp.id('home'), pg_temp.id('second'), now() - interval '1 hour')
  returning id) insert into ids select 'live', id from x;
update v2.matches set status = 'live' where id = pg_temp.id('live');
select pg_temp.ev('live', 'home', 'red_card', 'w');
select throws_ok($$ select pg_temp.ev('live', 'home', 'goal', 'w', null, 10) $$, '23514', null,
  'DB-2 live: a red card with no minute still blocks the player''s goals');
select throws_ok($$ select pg_temp.ev('live', 'home', 'goal', 'x', 'w', 12) $$, '23514', null,
  'DB-2 live: … and assists');

-- DB-3. Cancelling an invite isn't a former player ------------------------
insert into ids select 'inv1', v2.invite_to_team(pg_temp.id('home'), 'br_cara');
select lives_ok($$ select v2.cancel_team_invite(pg_temp.id('inv1')) $$, 'DB-3 an admin cancels an invite');
select is(pg_temp.status('inv1'), 'declined', 'DB-3 a cancelled invite ends as declined, not removed');
select lives_ok($$ insert into ids select 'inv2', v2.invite_to_team(pg_temp.id('home'), 'br_cara') $$,
  'DB-3 the same person can be invited again');
select pg_temp.login('00000000-0000-0000-0000-0000000009c1'); -- Cara
select lives_ok($$ select v2.respond_team_invite(pg_temp.id('inv2'), true) $$, 'DB-4 accepting an invite still works');
select is(pg_temp.status('inv2'), 'active', 'DB-4 … and puts Cara on the roster');

-- DB-4. Managers can't force a person onto the roster ---------------------
select pg_temp.login('00000000-0000-0000-0000-0000000009a1'); -- Alice
insert into ids select 'inv3', v2.invite_to_team(pg_temp.id('home'), 'br_bob');
select throws_ok($$ update v2.team_memberships set status = 'active' where id = pg_temp.id('inv3') $$, '42501', null,
  'DB-4 a manager can''t turn an invite into an active player');
select is(pg_temp.status('inv3'), 'invited', 'DB-4 the invite stays open');
select lives_ok($$ update v2.team_memberships set jersey_number = 23 where id = pg_temp.id('inv2') $$,
  'DB-4 managers still edit a linked player''s details');
select lives_ok($$ update v2.team_memberships set status = 'removed' where id = pg_temp.id('inv2') $$,
  'DB-4 managers still remove a linked player');
select throws_ok($$ update v2.team_memberships set status = 'active' where id = pg_temp.id('inv2') $$, '42501', null,
  'DB-4 … but can''t put them back without their consent');
with x as (insert into v2.team_memberships (team_id, display_name) values (pg_temp.id('home'), 'Name Only') returning id)
  insert into ids select 'spot', id from x;
update v2.team_memberships set status = 'removed' where id = pg_temp.id('spot');
select lives_ok($$ update v2.team_memberships set status = 'active' where id = pg_temp.id('spot') $$,
  'DB-4 a name-only spot can still be re-activated');
select is(pg_temp.status('spot'), 'active', 'DB-4 … and is active again');
select pg_temp.login('00000000-0000-0000-0000-0000000009e1'); -- Eve claims the spot
select v2.request_roster_claim(pg_temp.id('spot'));
select pg_temp.login('00000000-0000-0000-0000-0000000009a1');
select lives_ok($$ select v2.resolve_roster_claim(pg_temp.id('spot'), true) $$, 'DB-4 approving a roster claim still works');
select is((select profile_id from v2.team_memberships where id = pg_temp.id('spot')),
  '00000000-0000-0000-0000-0000000009e1'::uuid, 'DB-4 … and links Eve');

-- DB-5. No joining a concluded tournament ---------------------------------
insert into ids select 'cup', (v2.create_competition('BR Cup', '2026', 'league')).id;
insert into ids select 'ei_finn', v2.invite_team_to_edition(pg_temp.id('cup'), pg_temp.id('finn_team'));
insert into ids select 'ei_dan', v2.invite_team_to_edition(pg_temp.id('cup'), pg_temp.id('dan_team'));
select v2.set_edition_concluded(pg_temp.id('cup'), true);
select pg_temp.login('00000000-0000-0000-0000-0000000009f1'); -- Finn
select throws_ok($$ select v2.respond_entry_invite(pg_temp.id('ei_finn'), true) $$, 'P0001',
  'This tournament is concluded, so it can''t take new teams', 'DB-5 can''t accept an invite to a concluded tournament');
select lives_ok($$ select v2.respond_entry_invite(pg_temp.id('ei_finn'), false) $$, 'DB-5 declining still works');
select pg_temp.login('00000000-0000-0000-0000-0000000009a1');
select v2.set_edition_concluded(pg_temp.id('cup'), false);
select pg_temp.login('00000000-0000-0000-0000-0000000009d1'); -- Dan
select lives_ok($$ select v2.respond_entry_invite(pg_temp.id('ei_dan'), true) $$,
  'DB-5 accepting works while the tournament is open');
select ok(exists (select 1 from v2.entries where edition_id = pg_temp.id('cup') and team_id = pg_temp.id('dan_team')),
  'DB-5 … and enters the team');

-- DB-6. The logging team's admins resubmit a disputed friendly ------------
select pg_temp.login('00000000-0000-0000-0000-0000000009a1');
insert into ids select 'f_dis', v2.log_friendly(pg_temp.id('home'), pg_temp.id('finn_team'), null, true,
  now() - interval '1 hour', null, 1, 0);
select pg_temp.login('00000000-0000-0000-0000-0000000009f1');
select v2.respond_friendly(pg_temp.id('f_dis'), false, 'Wrong score');
select pg_temp.login('00000000-0000-0000-0000-0000000009e1'); -- Eve, scorekeeper only
select throws_ok($$ select v2.resubmit_friendly(pg_temp.id('f_dis')) $$, '42501', null,
  'DB-6 a scorekeeper can''t resubmit');
select pg_temp.login('00000000-0000-0000-0000-0000000009d1'); -- Dan, admin of the logging team
select lives_ok($$ select v2.resubmit_friendly(pg_temp.id('f_dis')) $$, 'DB-6 a co-admin of the logging team resubmits');
select is((select trust::text from v2.matches where id = pg_temp.id('f_dis')), 'pending', 'DB-6 … and it waits for confirmation again');
select pg_temp.login('00000000-0000-0000-0000-0000000009f1');
select v2.respond_friendly(pg_temp.id('f_dis'), false, 'Still wrong');
select throws_ok($$ select v2.resubmit_friendly(pg_temp.id('f_dis')) $$, '42501', null,
  'DB-6 the opponent can''t resubmit');
select pg_temp.login('00000000-0000-0000-0000-0000000009a1'); -- Alice, who logged it
select lives_ok($$ select v2.resubmit_friendly(pg_temp.id('f_dis')) $$, 'DB-6 the person who logged it still can');

select * from finish();
rollback;
