-- 0011 feedback round: goal details replace unknown goals, friendly locking,
-- one captain, invites with position/captain, team access hand-over,
-- tournament invite links, knockouts after groups, concluding.
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a6', 'alice6@test.local'),
  ('00000000-0000-0000-0000-0000000000b6', 'bob6@test.local'),
  ('00000000-0000-0000-0000-0000000000c6', 'cara6@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;
create temporary table ids (k text primary key, v uuid);
grant all on ids to authenticated;
create temporary table codes (k text primary key, v text);
grant all on codes to authenticated;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from ids where k = key $$;
grant execute on function pg_temp.id(text) to authenticated;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
select v2.complete_onboarding('alice_f6', 'Alice', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'alice_team', (v2.create_team('Alice Six FC')).id;
select pg_temp.login('00000000-0000-0000-0000-0000000000b6');
select v2.complete_onboarding('bob_f6', 'Bob', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'bob_team', (v2.create_team('Bob Six United')).id;
select pg_temp.login('00000000-0000-0000-0000-0000000000c6');
select v2.complete_onboarding('cara_f6', 'Cara', array['player']::v2.person_role[], '1990-01-01');

-- 1. Goal details replace unknown goals after full time ------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
insert into v2.team_memberships (team_id, display_name, jersey_number)
values (pg_temp.id('alice_team'), 'Ana Striker', 9), (pg_temp.id('alice_team'), 'Ali Mid', 8);
insert into ids select 'ana', id from v2.team_memberships where display_name = 'Ana Striker';
insert into ids select 'ali', id from v2.team_memberships where display_name = 'Ali Mid';
insert into ids select 'f1', v2.log_friendly(pg_temp.id('alice_team'), pg_temp.id('bob_team'),
  null, true, now() - interval '2 hours', 'Park', 3, 1);
create function pg_temp.unknown(team uuid) returns int language sql as $$
  select count(*)::int from v2.match_events
   where match_id = pg_temp.id('f1') and team_id = team and type = 'goal'
     and membership_id is null and voided_at is null
$$;
grant execute on function pg_temp.unknown(uuid) to authenticated;
create function pg_temp.score(m text) returns text language sql as $$
  select home_score || '-' || away_score from v2.matches where id = pg_temp.id(m)
$$;
grant execute on function pg_temp.score(text) to authenticated;

insert into ids select 'g1', v2.log_event(pg_temp.id('f1'), pg_temp.id('alice_team'), 'goal', pg_temp.id('ana'), pg_temp.id('ali'), 12);
select is(pg_temp.score('f1'), '3-1', 'a detailed goal after full time keeps the score');
select is(pg_temp.unknown(pg_temp.id('alice_team')), 2, '… and fills in one unknown goal');
select isnt((select replaces_event from v2.match_events where id = pg_temp.id('g1')), null, '… remembering which one');
select v2.log_event(pg_temp.id('f1'), pg_temp.id('bob_team'), 'own_goal', null, null, 30);
select is(pg_temp.score('f1') || ' / ' || pg_temp.unknown(pg_temp.id('alice_team')), '3-1 / 1',
  'an own goal fills in the other side''s unknown goal');
select v2.void_event(pg_temp.id('g1'));
select is(pg_temp.score('f1') || ' / ' || pg_temp.unknown(pg_temp.id('alice_team')), '3-1 / 2',
  'removing the detailed goal brings the unknown goal back');
select v2.log_event(pg_temp.id('f1'), pg_temp.id('alice_team'), 'goal', pg_temp.id('ana'));
select v2.log_event(pg_temp.id('f1'), pg_temp.id('alice_team'), 'penalty_goal', pg_temp.id('ana'));
select is(pg_temp.score('f1') || ' / ' || pg_temp.unknown(pg_temp.id('alice_team')), '3-1 / 0', 'all unknown goals filled in');
select v2.log_event(pg_temp.id('f1'), pg_temp.id('alice_team'), 'goal', pg_temp.id('ali'));
select is(pg_temp.score('f1'), '4-1', 'with no unknown goal left, a goal adds to the score');
select is((select minute from v2.match_events where match_id = pg_temp.id('f1') and membership_id = pg_temp.id('ali') and voided_at is null),
  null, 'no minute stays empty (not 0)');

insert into ids select 'f2', v2.log_friendly(pg_temp.id('alice_team'), pg_temp.id('bob_team'), null, true, null, null, 1, 0);
update v2.matches set status = 'live' where id = pg_temp.id('f2');
select v2.log_event(pg_temp.id('f2'), pg_temp.id('alice_team'), 'goal', pg_temp.id('ana'));
select is(pg_temp.score('f2'), '2-0', 'while live, every goal is a new goal');
update v2.matches set status = 'finished' where id = pg_temp.id('f2');

-- 2. Locking friendlies --------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000b6');
select throws_ok($$ select v2.lock_match(pg_temp.id('f1'), true) $$, '42501', null,
  'the opponent cannot lock the logger''s friendly');
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
select lives_ok($$ select v2.lock_match(pg_temp.id('f1'), true) $$, 'the logging team locks its friendly');
select is((select (locked_at is not null) || ' ' || trust from v2.matches where id = pg_temp.id('f1')), 'true pending',
  'locking a friendly keeps its trust level');
select throws_ok($$ select v2.log_event(pg_temp.id('f1'), pg_temp.id('alice_team'), 'goal') $$, 'P0001', null,
  'a locked friendly is frozen');
select lives_ok($$ select v2.lock_match(pg_temp.id('f1'), false) $$, 'and can be unlocked again');
select pg_temp.login('00000000-0000-0000-0000-0000000000b6');
select v2.respond_friendly(pg_temp.id('f2'), false, 'Wrong score');
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
select throws_ok($$ select v2.lock_match(pg_temp.id('f2'), true) $$, 'P0001', null, 'a disputed friendly cannot be locked');
select pg_temp.login('00000000-0000-0000-0000-0000000000b6');
select v2.respond_friendly(pg_temp.id('f1'), true);
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
select throws_ok($$ select v2.lock_match(pg_temp.id('f1'), false) $$, 'P0001', null,
  'a result both teams confirmed stays locked');

-- 3. One captain; invites with position + captain ------------------------
update v2.team_memberships set is_captain = true where id = pg_temp.id('ana');
update v2.team_memberships set is_captain = true where id = pg_temp.id('ali');
select is((select string_agg(display_name, ',') from v2.team_memberships where team_id = pg_temp.id('alice_team') and is_captain),
  'Ali Mid', 'making a new captain clears the old one');
insert into ids select 'inv', v2.invite_to_team(pg_temp.id('alice_team'), 'cara_f6', 'player', 7, 'FWD', true);
select is((select position::text || ' ' || is_captain || ' ' || status from v2.team_memberships where id = pg_temp.id('inv')),
  'FWD true invited', 'an invite carries position and captaincy');
select is((select count(*)::int from v2.team_memberships where team_id = pg_temp.id('alice_team') and is_captain and status = 'active'),
  1, 'the current captain stays until the invite is accepted');
select pg_temp.login('00000000-0000-0000-0000-0000000000c6');
select v2.respond_team_invite(pg_temp.id('inv'), true);
select is((select string_agg(display_name, ',') from v2.team_memberships where team_id = pg_temp.id('alice_team') and is_captain),
  'Cara', 'accepting a captain invite makes them the only captain');

-- 4. Team access hand-over -------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000b6');
select throws_ok($$ select v2.grant_team_access(pg_temp.id('alice_team'), 'cara_f6', 'admin') $$, '42501', null,
  'only the team''s owners/admins can give access');
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
select throws_ok($$ select v2.grant_team_access(pg_temp.id('alice_team'), 'nobody_f6', 'admin') $$, 'P0002', null,
  'unknown handle');
select throws_ok($$ select v2.grant_team_access(pg_temp.id('alice_team'), 'cara_f6', 'admin', true) $$, '22023', null,
  'stepping down only goes with handing over ownership');
select v2.grant_team_access(pg_temp.id('alice_team'), '@cara_f6', 'owner', true);
select is((select string_agg(a.handle || ':' || m.role, ',' order by a.handle)
             from v2.organization_members m join v2.profiles p on p.id = m.profile_id join v2.actors a on a.id = p.actor_id
            where m.org_id = (select org_id from v2.teams where id = pg_temp.id('alice_team'))),
  'alice_f6:admin,cara_f6:owner', 'ownership handed to the captain; the old owner stays as admin');
select throws_ok($$ select v2.grant_team_access(pg_temp.id('alice_team'), 'bob_f6', 'owner') $$, '42501', null,
  'admins cannot make owners');
select pg_temp.login('00000000-0000-0000-0000-0000000000c6');
select ok(exists (select 1 from v2.notifications where team_id = pg_temp.id('alice_team') and kind = 'team_access_granted'),
  'the new owner is notified');
select ok(private.can_manage_team(pg_temp.id('alice_team')), 'the new owner can manage the team');

-- 5. Tournament invite links ----------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
insert into ids select 'ed', (v2.create_competition('Six Cup', '2026', 'groups')).id;
insert into ids select 't1', (v2.create_team('Six One')).id;
insert into ids select 't2', (v2.create_team('Six Two')).id;
insert into ids select 't3', (v2.create_team('Six Three')).id;
insert into v2.entries (edition_id, team_id, group_label) values
  (pg_temp.id('ed'), pg_temp.id('t1'), 'A'), (pg_temp.id('ed'), pg_temp.id('t2'), 'A'), (pg_temp.id('ed'), pg_temp.id('t3'), 'B');
select pg_temp.login('00000000-0000-0000-0000-0000000000b6');
select throws_ok($$ select v2.set_edition_invite_link(pg_temp.id('ed'), true) $$, '42501', null,
  'only organisers make invite links');
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
insert into codes select 'c', v2.set_edition_invite_link(pg_temp.id('ed'), true);
select matches((select v from codes where k = 'c'), '^[a-f0-9]{32}$', 'the code is 32 hex characters');
select pg_temp.login('00000000-0000-0000-0000-0000000000b6');
select is_empty($$ select 1 from v2.edition_invite_links $$, 'other people cannot read the codes');
select is((select name || ' ' || team_count from v2.edition_for_invite((select v from codes where k = 'c'))), 'Six Cup 3',
  'the link shows the tournament');
select throws_ok($$ select v2.join_edition_by_invite((select v from codes where k = 'c'), pg_temp.id('t1')) $$, '42501', null,
  'you can only enter teams you manage');
select throws_ok($$ select v2.join_edition_by_invite(repeat('0', 32), pg_temp.id('bob_team')) $$, 'P0002', null,
  'a wrong code is rejected');
select is(v2.join_edition_by_invite((select v from codes where k = 'c'), pg_temp.id('bob_team')), 'six-cup-2026',
  'joining returns the tournament slug');
select is((select group_label from v2.entries where team_id = pg_temp.id('bob_team')), 'B', 'the team goes into the smallest group');
select throws_ok($$ select v2.join_edition_by_invite((select v from codes where k = 'c'), pg_temp.id('bob_team')) $$, '23505', null,
  'no double entry');
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
select ok(exists (select 1 from v2.notifications where edition_id = pg_temp.id('ed') and kind = 'entry_joined'),
  'organisers hear about the new team');

-- 6. Knockouts after the group stage --------------------------------------
insert into v2.matches (kind, edition_id, home_team_id, away_team_id) values
  ('competition', pg_temp.id('ed'), pg_temp.id('t1'), pg_temp.id('t2')),
  ('competition', pg_temp.id('ed'), pg_temp.id('t3'), pg_temp.id('bob_team'));
select throws_ok($$ select v2.generate_bracket(pg_temp.id('ed'), array[pg_temp.id('t1'), pg_temp.id('t3')]) $$, 'P0001', null,
  'group matches must be finished first');
update v2.matches set status = 'finished' where edition_id = pg_temp.id('ed');
select is(v2.generate_bracket(pg_temp.id('ed'),
  array[pg_temp.id('t1'), pg_temp.id('t3'), pg_temp.id('bob_team'), pg_temp.id('t2')]), 2, 'semi-finals created');
select is((select string_agg(round_label, ',') from v2.matches where edition_id = pg_temp.id('ed') and bracket_round = 1),
  'Semi-final,Semi-final', 'with knockout round names');
select throws_ok($$ select v2.generate_bracket(pg_temp.id('ed'), array[pg_temp.id('t1'), pg_temp.id('t3')]) $$, 'P0001', null,
  'only one knockout stage');
select throws_ok($$ update v2.matches set status = 'finished'
                     where edition_id = pg_temp.id('ed') and bracket_round = 1 and bracket_slot = 0 $$, '23514', null,
  'a knockout match in a group competition cannot end level');

-- 7. Concluding --------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000b6');
select throws_ok($$ select v2.set_edition_concluded(pg_temp.id('ed'), true, pg_temp.id('t1')) $$, '42501', null,
  'only organisers conclude');
select pg_temp.login('00000000-0000-0000-0000-0000000000a6');
select throws_ok($$ select v2.set_edition_concluded(pg_temp.id('ed'), true, pg_temp.id('alice_team')) $$, '23514', null,
  'the champion must be in the tournament');
select v2.set_edition_concluded(pg_temp.id('ed'), true, pg_temp.id('t1'));
select is((select (concluded_at is not null) || ' ' || (champion_team_id = pg_temp.id('t1')) from v2.competition_editions where id = pg_temp.id('ed')),
  'true true', 'concluded with a champion');
select is_empty($$ select 1 from v2.edition_invite_links where edition_id = pg_temp.id('ed') $$,
  'concluding turns the invite link off');
select v2.set_edition_concluded(pg_temp.id('ed'), false);
select is((select concluded_at from v2.competition_editions where id = pg_temp.id('ed')), null, 'and it can be reopened');

select * from finish();
rollback;
