-- 0013 match integrity: the 2026-12-11 logic scenarios (KI-133 … KI-143).
-- Each check states what must happen in a real match. Same-moment (race)
-- cases need two sessions and are not covered here; see DEVELOPER_LOG.
begin;
create extension if not exists pgtap with schema extensions;
select plan(62);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000008a1', 'mi_alice@test.local'),
  ('00000000-0000-0000-0000-0000000008b1', 'mi_bob@test.local'),
  ('00000000-0000-0000-0000-0000000008c1', 'mi_cara@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
create temporary table ids (k text primary key, v uuid);
create temporary sequence ko_seq;
grant all on ids to authenticated;
grant usage on sequence ko_seq to authenticated;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from ids where k = key $$;
-- New match in an edition, with a distinct past kick-off, in the given status.
create function pg_temp.mk(p_edition text, p_home text, p_away text, p_status text default 'live') returns uuid
language plpgsql as $$
declare mid uuid;
begin
  insert into v2.matches (kind, edition_id, home_team_id, away_team_id, kickoff_at)
  values ('competition', pg_temp.id(p_edition), pg_temp.id(p_home), pg_temp.id(p_away),
          now() - make_interval(days => nextval('ko_seq')::int))
  returning id into mid;
  if p_status <> 'scheduled' then
    update v2.matches set status = p_status::v2.match_status where id = mid;
  end if;
  return mid;
end $$;
create function pg_temp.ev(p_match text, p_team text, p_type text, p_player text default null,
                           p_assist text default null, p_minute int default null) returns uuid
language sql as $$
  select v2.log_event(pg_temp.id(p_match), pg_temp.id(p_team), p_type, pg_temp.id(p_player),
                      pg_temp.id(p_assist), p_minute);
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- Setup: Alice runs every team and tournament; Bob runs one team; Cara plays.
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000008a1');
select v2.complete_onboarding('mi_alice', 'Alice MI', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'home', (v2.create_team('MI Home FC')).id;
insert into ids select 'away', (v2.create_team('MI Away FC')).id;
insert into ids select 'third', (v2.create_team('MI Third FC')).id;
insert into ids select 'ka', (v2.create_team('MI KO Alpha')).id;
insert into ids select 'kb', (v2.create_team('MI KO Bravo')).id;
insert into ids select 'kc', (v2.create_team('MI KO Charlie')).id;
insert into ids select 'kd', (v2.create_team('MI KO Delta')).id;
insert into ids select 'g1', (v2.create_team('MI Group One')).id;
insert into ids select 'g2', (v2.create_team('MI Group Two')).id;
insert into ids select 'g3', (v2.create_team('MI Group Three')).id;
insert into ids select 'league', (v2.create_competition('MI League', '2026', 'league')).id;
insert into ids select 'mini', (v2.create_competition('MI Mini League', '2026', 'league')).id;
insert into ids select 'ko', (v2.create_competition('MI KO Cup', '2026', 'knockout')).id;
insert into ids select 'groups', (v2.create_competition('MI Group Cup', '2026', 'groups')).id;
insert into v2.entries (edition_id, team_id) values
  (pg_temp.id('league'), pg_temp.id('home')), (pg_temp.id('league'), pg_temp.id('away')),
  (pg_temp.id('league'), pg_temp.id('third')),
  (pg_temp.id('mini'), pg_temp.id('home')), (pg_temp.id('mini'), pg_temp.id('away')),
  (pg_temp.id('ko'), pg_temp.id('ka')), (pg_temp.id('ko'), pg_temp.id('kb')),
  (pg_temp.id('ko'), pg_temp.id('kc')), (pg_temp.id('ko'), pg_temp.id('kd'));
insert into v2.entries (edition_id, team_id, group_label) values
  (pg_temp.id('groups'), pg_temp.id('g1'), 'A'), (pg_temp.id('groups'), pg_temp.id('g3'), 'A'),
  (pg_temp.id('groups'), pg_temp.id('g2'), 'B');
with x as (insert into v2.team_memberships (team_id, display_name, jersey_number) values (pg_temp.id('home'), 'Hal', 9) returning id) insert into ids select 'h1', id from x;
with x as (insert into v2.team_memberships (team_id, display_name, jersey_number) values (pg_temp.id('home'), 'Hugo', 7) returning id) insert into ids select 'h2', id from x;
with x as (insert into v2.team_memberships (team_id, display_name, jersey_number) values (pg_temp.id('home'), 'Gary', 11) returning id) insert into ids select 'hgone', id from x;
update v2.team_memberships set status = 'removed' where id = pg_temp.id('hgone');
with x as (insert into v2.team_memberships (team_id, display_name, jersey_number) values (pg_temp.id('away'), 'Abe', 10) returning id) insert into ids select 'a1', id from x;
reset role;
-- Rows the API can't write directly: a pending invite, one person on two rosters.
select pg_temp.login('00000000-0000-0000-0000-0000000008c1');
set local role authenticated;
select v2.complete_onboarding('mi_cara', 'Cara MI', array['player']::v2.person_role[], '1995-01-01');
reset role;
with x as (insert into v2.team_memberships (team_id, display_name, status, profile_id)
  values (pg_temp.id('home'), 'Ivy', 'invited', '00000000-0000-0000-0000-0000000008c1') returning id) insert into ids select 'hinv', id from x;
with x as (insert into v2.team_memberships (team_id, display_name, profile_id)
  values (pg_temp.id('third'), 'Cara T', '00000000-0000-0000-0000-0000000008c1') returning id) insert into ids select 'cara_t', id from x;
with x as (insert into v2.team_memberships (team_id, display_name, profile_id)
  values (pg_temp.id('away'), 'Cara A', '00000000-0000-0000-0000-0000000008c1') returning id) insert into ids select 'cara_a', id from x;
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000008b1');
select v2.complete_onboarding('mi_bob', 'Bob MI', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'bob', (v2.create_team('MI Bob United')).id;
select pg_temp.login('00000000-0000-0000-0000-0000000008a1');
insert into ids select 'alice_fr', (v2.create_team('MI Alice XI')).id;

-- A. Discipline -------------------------------------------------------------
insert into ids select 'm_red', pg_temp.mk('league', 'home', 'away');
select pg_temp.ev('m_red', 'home', 'red_card', 'h1', null, 30);
select throws_ok($$ select pg_temp.ev('m_red', 'home', 'goal', 'h1', null, 60) $$, '23514', null, 'A1 sent-off player can''t score');
select throws_ok($$ select pg_temp.ev('m_red', 'home', 'goal', 'h2', 'h1', 60) $$, '23514', null, 'A2 … or assist');
select throws_ok($$ select pg_temp.ev('m_red', 'home', 'penalty_goal', 'h1', null, 70) $$, '23514', null, 'A3 … or score a penalty');
select throws_ok($$ select pg_temp.ev('m_red', 'home', 'own_goal', 'h1', null, 72) $$, '23514', null, 'A4 … or an own goal');
select throws_ok($$ select pg_temp.ev('m_red', 'home', 'yellow_card', 'h1', null, 75) $$, '23514', null, 'A5 … or get a yellow');
select throws_ok($$ select pg_temp.ev('m_red', 'home', 'red_card', 'h1', null, 80) $$, '23514', null, 'A6 … or a second red');
select throws_ok($$ select pg_temp.ev('m_red', 'home', 'penalty_miss', 'h1', null, 82) $$, '23514', null, 'A7 … or miss a penalty');
select throws_ok($$ select pg_temp.ev('m_red', 'home', 'motm', 'h1') $$, '23514', null, 'A15 … or be Player of the Match');
select lives_ok($$ select pg_temp.ev('m_red', 'home', 'goal', 'h1', null, 20) $$, 'a goal before the red card is fine');

insert into ids select 'm_yel', pg_temp.mk('league', 'home', 'away');
select throws_ok($$ select pg_temp.ev('m_yel', 'home', 'second_yellow', 'h1', null, 20) $$, '23514', null, 'A8 second yellow needs a first');
select pg_temp.ev('m_yel', 'home', 'yellow_card', 'h1', null, 10);
select throws_ok($$ select pg_temp.ev('m_yel', 'home', 'yellow_card', 'h1', null, 40) $$, '23514', null, 'A9 no two plain yellows');
select lives_ok($$ select pg_temp.ev('m_yel', 'home', 'second_yellow', 'h1', null, 40) $$, 'second yellow after a yellow');
select throws_ok($$ select pg_temp.ev('m_yel', 'home', 'goal', 'h1', null, 60) $$, '23514', null, 'A10 off after two yellows: no goal');
select throws_ok($$ select pg_temp.ev('m_yel', 'home', 'yellow_card', 'h1', null, 70) $$, '23514', null, 'A11 … no third yellow');

insert into ids select 'm_late', pg_temp.mk('league', 'home', 'away');
select pg_temp.ev('m_late', 'home', 'goal', 'h1', null, 80);
select throws_ok($$ select pg_temp.ev('m_late', 'home', 'red_card', 'h1', null, 50) $$, '23514', null,
  'A12 a late-logged red can''t come before the same player''s later goal');
select lives_ok($$ select pg_temp.ev('m_late', 'home', 'red_card', 'h1', null, 85) $$, 'A13 red after the goal is fine');
select v2.undo_last_event(pg_temp.id('m_late'));
select lives_ok($$ select pg_temp.ev('m_late', 'home', 'goal', 'h1', null, 88) $$, 'A14 an undone red card no longer counts');

-- B. Lifecycle --------------------------------------------------------------
insert into ids select 'm_sched', pg_temp.mk('league', 'home', 'away', 'scheduled');
select throws_ok($$ select pg_temp.ev('m_sched', 'home', 'goal', 'h1', null, 10) $$, 'P0001', null, 'B1 no goals before kick-off');
select throws_ok($$ select v2.adjust_score(pg_temp.id('m_sched'), true, 1) $$, 'P0001', null, 'B2 no quick +1 before kick-off');
insert into ids select 'm_canc', pg_temp.mk('league', 'home', 'away', 'cancelled');
select throws_ok($$ select pg_temp.ev('m_canc', 'home', 'goal', 'h1', null, 10) $$, 'P0001', null, 'B3 no goals on a cancelled match');
insert into ids select 'm_post', pg_temp.mk('league', 'home', 'away', 'postponed');
select throws_ok($$ select pg_temp.ev('m_post', 'home', 'goal', 'h1', null, 10) $$, 'P0001', null, 'B4 no goals on a postponed match');
insert into ids select 'm_back', pg_temp.mk('league', 'home', 'away');
select pg_temp.ev('m_back', 'home', 'goal', 'h1', null, 10);
update v2.matches set status = 'finished' where id = pg_temp.id('m_back');
select throws_ok($$ update v2.matches set status = 'scheduled' where id = pg_temp.id('m_back') $$, 'P0001', null,
  'B5 a match with goals can''t go back to scheduled');
update v2.matches set status = 'cancelled' where id = pg_temp.id('m_back');
select is((select home_score || '-' || away_score || ' ' || (select count(*) from v2.match_events
             where match_id = pg_temp.id('m_back') and voided_at is null)
           from v2.matches where id = pg_temp.id('m_back')), '0-0 0', 'B6 cancelling voids the goals');
insert into ids select 'm_future', pg_temp.mk('league', 'home', 'away', 'scheduled');
select throws_ok($$ update v2.matches set kickoff_at = now() + interval '7 days', status = 'finished' where id = pg_temp.id('m_future') $$,
  '23514', null, 'B7 a match next week can''t be finished');

-- C. Shoot-outs -------------------------------------------------------------
insert into ids select 'm_pen', pg_temp.mk('league', 'home', 'away');
select throws_ok($$ update v2.matches set home_pens = 5, away_pens = 4 where id = pg_temp.id('m_pen') $$, '23514', null,
  'C1 no shoot-outs in a league');
select v2.generate_bracket(pg_temp.id('ko'), array[pg_temp.id('ka'), pg_temp.id('kb'), pg_temp.id('kc'), pg_temp.id('kd')]);
insert into ids select 'sf0', id from v2.matches where edition_id = pg_temp.id('ko') and bracket_round = 1 and bracket_slot = 0;
insert into ids select 'sf1', id from v2.matches where edition_id = pg_temp.id('ko') and bracket_round = 1 and bracket_slot = 1;
update v2.matches set status = 'live' where id in (pg_temp.id('sf0'), pg_temp.id('sf1'));
select v2.adjust_score(pg_temp.id('sf0'), true, 1);
select v2.adjust_score(pg_temp.id('sf0'), true, 1);
select v2.adjust_score(pg_temp.id('sf0'), false, 1);
select throws_ok($$ update v2.matches set home_pens = 3, away_pens = 5 where id = pg_temp.id('sf0') $$, '23514', null,
  'C2 no shoot-out after a 2-1');
select throws_ok($$ select pg_temp.ev('sf0', 'ka', 'goal', null, null, 140) $$, '22023', null,
  'a knockout goal at 140'' is after extra time');

-- D. Bracket ----------------------------------------------------------------
update v2.matches set status = 'finished' where id = pg_temp.id('sf0');
select v2.adjust_score(pg_temp.id('sf1'), true, 1);
update v2.matches set status = 'finished' where id = pg_temp.id('sf1');
select is((select home_team_id || ' ' || away_team_id from v2.matches where edition_id = pg_temp.id('ko') and bracket_round = 2),
  pg_temp.id('ka') || ' ' || pg_temp.id('kb'), 'D0 final is Alpha v Bravo');
select throws_ok($$ select v2.adjust_score(pg_temp.id('sf0'), true, -1) $$, 'P0001', null,
  'D1 a goal can''t be removed so the semi ends level after the final exists');
select throws_ok($$ select v2.adjust_score(pg_temp.id('sf1'), false, 1); select v2.adjust_score(pg_temp.id('sf1'), false, 1) $$,
  'P0001', null, 'D2 a semi can''t be corrected so the other team wins after the final exists');
select throws_ok($$ update v2.matches set status = 'live' where id = pg_temp.id('sf1') $$, 'P0001', null,
  'D3 a semi can''t be re-opened after the final exists');
select lives_ok($$ select v2.adjust_score(pg_temp.id('sf0'), true, 1); select v2.adjust_score(pg_temp.id('sf0'), false, 1) $$,
  'a correction that keeps the same winner is fine (3-2)');
select lives_ok($$ select pg_temp.ev('sf1', 'kb', 'goal', null, null, 30) $$,
  'filling in goal details after full time keeps the winner');
select is((select home_score || '-' || away_score from v2.matches where id = pg_temp.id('sf1')), '1-0',
  '… and the score (the detail replaces the unknown goal)');

-- E. Rosters ----------------------------------------------------------------
insert into ids select 'm_ros', pg_temp.mk('league', 'home', 'away');
select throws_ok($$ select pg_temp.ev('m_ros', 'home', 'goal', 'hinv', null, 10) $$, '23514', null, 'E1 an invited player can''t score');
select throws_ok($$ select pg_temp.ev('m_ros', 'home', 'goal', 'hgone', null, 12) $$, '23514', null, 'E2 a removed player can''t score');
insert into ids select 'm_both', pg_temp.mk('league', 'third', 'away');
select pg_temp.ev('m_both', 'third', 'goal', 'cara_t', null, 10);
select throws_ok($$ select pg_temp.ev('m_both', 'away', 'goal', 'cara_a', null, 20) $$, '23514', null,
  'E6 one person can''t play for both sides');

-- F. Events -----------------------------------------------------------------
insert into ids select 'm_f', pg_temp.mk('league', 'home', 'away');
select lives_ok($$ select pg_temp.ev('m_f', 'home', 'motm', null) $$, 'F3 Player of the Match with no player stays allowed');
select throws_ok($$ select pg_temp.ev('m_f', 'away', 'motm', 'a1') $$, 'P0001', null, 'F4 only one Player of the Match');
select throws_ok($$ insert into v2.match_events (match_id, team_id, type) values (pg_temp.id('m_f'), pg_temp.id('away'), 'motm') $$,
  '42501', null, 'events are still written only through the functions');
select throws_ok($$ select pg_temp.ev('m_f', 'home', 'goal', 'h2', null, 140) $$, '22023', null,
  'F5 no goal at 140'' in a 90-minute league match');
select lives_ok($$ select pg_temp.ev('m_f', 'home', 'goal', 'h2', null, 98) $$, 'stoppage time is fine');

-- H. Tournament structure ---------------------------------------------------
select throws_ok(format($$ insert into v2.matches (kind, edition_id, home_team_id, away_team_id, kickoff_at)
  values ('competition', %L, %L, %L, %L) $$, pg_temp.id('league'), pg_temp.id('home'), pg_temp.id('third'),
  (select kickoff_at from v2.matches where id = pg_temp.id('m_f'))), '23514', null,
  'H1 a team can''t have two matches at the same kick-off');
select throws_ok($$ delete from v2.entries where edition_id = pg_temp.id('league') and team_id = pg_temp.id('away') $$,
  'P0001', null, 'H2 a team that has played can''t be removed');
select throws_ok($$ update v2.competition_editions set format = 'knockout' where id = pg_temp.id('league') $$,
  'P0001', null, 'H3 format can''t change once fixtures exist');
select throws_ok($$ update v2.competition_editions set points_win = 1, points_draw = 3 where id = pg_temp.id('mini') $$,
  '23514', null, 'H4 a draw can''t be worth more than a win');
select throws_ok(format($$ insert into v2.matches (kind, edition_id, home_team_id, away_team_id) values ('competition', %L, %L, %L) $$,
  pg_temp.id('groups'), pg_temp.id('g1'), pg_temp.id('g2')), '23514', null, 'H5 group matches stay inside a group');
insert into ids select 'm_grp', pg_temp.mk('groups', 'g1', 'g3', 'finished');
select throws_ok($$ update v2.entries set group_label = 'B' where edition_id = pg_temp.id('groups') and team_id = pg_temp.id('g3') $$,
  'P0001', null, 'H6 a team can''t change group after playing');
insert into ids select 'm_mini', pg_temp.mk('mini', 'home', 'away');
select throws_ok($$ select v2.set_edition_concluded(pg_temp.id('mini'), true, pg_temp.id('home')) $$, 'P0001', null,
  'H7 can''t conclude with a match live');
update v2.matches set status = 'finished' where id = pg_temp.id('m_mini');
select v2.set_edition_concluded(pg_temp.id('mini'), true, pg_temp.id('home'));
select throws_ok($$ select pg_temp.ev('m_mini', 'away', 'goal', 'a1', null, 50) $$, 'P0001', null, 'H8 no goals after concluding');
select throws_ok(format($$ insert into v2.matches (kind, edition_id, home_team_id, away_team_id) values ('competition', %L, %L, %L) $$,
  pg_temp.id('mini'), pg_temp.id('away'), pg_temp.id('home')), 'P0001', null, 'H9 no new fixtures after concluding');
select v2.set_edition_concluded(pg_temp.id('mini'), false);
select lives_ok($$ select pg_temp.ev('m_mini', 'away', 'goal', 'a1', null, 50) $$, 'a re-opened tournament can be corrected');
select lives_ok($$ select v2.set_edition_concluded(pg_temp.id('mini'), true, pg_temp.id('away')) $$,
  'H10 organisers still name any entered team champion');

-- Unplayed fixtures go with a removed team.
insert into ids select 'lone', (v2.create_team('MI Lone FC')).id;
insert into v2.entries (edition_id, team_id) values (pg_temp.id('league'), pg_temp.id('lone'));
insert into ids select 'm_lone', pg_temp.mk('league', 'lone', 'home', 'scheduled');
delete from v2.entries where edition_id = pg_temp.id('league') and team_id = pg_temp.id('lone');
select is_empty($$ select 1 from v2.matches where id = pg_temp.id('m_lone') $$, 'removing a team that never played drops its fixtures');

-- I. Friendlies -------------------------------------------------------------
insert into ids select 'fr', v2.log_friendly(pg_temp.id('alice_fr'), pg_temp.id('bob'), null, true,
  now() - interval '2 hours', null, 2, 1, 'UTC', '33333333-3333-3333-3333-333333333333');
select is(v2.log_friendly(pg_temp.id('alice_fr'), pg_temp.id('bob'), null, true,
  now() - interval '2 hours', null, 2, 1, 'UTC', '33333333-3333-3333-3333-333333333333'), pg_temp.id('fr'),
  'R4 the same request twice stores one friendly');
select pg_temp.login('00000000-0000-0000-0000-0000000008b1');
select throws_ok($$ select v2.adjust_score(pg_temp.id('fr'), false, 1) $$, '42501', null, 'I1 the opponent can''t edit the score');
update v2.matches set status = 'cancelled' where id = pg_temp.id('fr');
select is((select status::text from v2.matches where id = pg_temp.id('fr')), 'finished', 'I2 … or the status');
select throws_ok($$ select v2.undo_last_event(pg_temp.id('fr')) $$, '42501', null, 'I3 … or undo the logger''s goals');
select lives_ok($$ select v2.respond_friendly(pg_temp.id('fr'), true) $$, 'the opponent still confirms');
select pg_temp.login('00000000-0000-0000-0000-0000000008a1');
select lives_ok($$ select v2.log_friendly(pg_temp.id('alice_fr'), pg_temp.id('bob'), null, true, now() + interval '20 hours', null, 1, 0) $$,
  'I5 friendlies up to a day ahead stay allowed (time zones)');

-- Concurrency guards that a single session can see.
select is((select count(*)::int from pg_indexes where indexname = 'match_events_one_motm'), 1,
  'R1 one Player of the Match per match is a unique index');
select ok((select pg_get_functiondef('private.advance_bracket'::regproc) ~ 'for update'),
  'R2 bracket advancement locks the edition');

select * from finish();
rollback;
