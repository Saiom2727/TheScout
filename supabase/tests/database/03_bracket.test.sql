-- Knockout bracket: byes, auto-advance, shoot-out rule.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'ko@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;

select pg_temp.login('00000000-0000-0000-0000-0000000000e1'); set local role authenticated;
select v2.complete_onboarding('ko_host', 'KO Host', array['coach']::v2.person_role[], '1990-01-01');
select v2.create_competition('Cup', '2026', 'knockout');
select v2.create_team('T' || i) from generate_series(1, 5) i;
insert into v2.entries (edition_id, team_id) select e.id, t.id from v2.competition_editions e, v2.teams t;

create temporary table seeds as select array_agg(id order by name) as ids from v2.teams;
select is(v2.generate_bracket((select id from v2.competition_editions), (select ids from seeds)), 2,
  '5 teams in a bracket of 8: creates T4–T5 and T1–T2 (T1, T2, T3 get byes)');
select is((select bracket_size from v2.competition_editions), 8, 'bracket size rounds up to 8');
select is((select count(*)::int from v2.matches where bracket_round = 1), 1, 'one first-round match (4 vs 5)');
select is((select h.name || '-' || a.name from v2.matches m join v2.teams h on h.id = m.home_team_id join v2.teams a on a.id = m.away_team_id
           where bracket_round = 2 and bracket_slot = 0), 'T1-T2', 'bye winners meet in round 2 straight away');
select is((select round_label from v2.matches where bracket_round = 2 limit 1), 'Semi-final', 'round names follow the size');

-- 4 vs 5 ends 1-1: cannot finish without a shoot-out
update v2.matches set status = 'live' where bracket_round = 1;
select v2.adjust_score((select id from v2.matches where bracket_round = 1), true, 1);
select v2.adjust_score((select id from v2.matches where bracket_round = 1), false, 1);
select throws_ok($$ update v2.matches set status = 'finished' where bracket_round = 1 $$,
  '23514', null, 'a level knockout match needs a shoot-out');
update v2.matches set home_pens = 4, away_pens = 3 where bracket_round = 1;
update v2.matches set status = 'finished' where bracket_round = 1;
select is((select h.name || '-' || a.name from v2.matches m join v2.teams h on h.id = m.home_team_id join v2.teams a on a.id = m.away_team_id
           where bracket_round = 2 and bracket_slot = 1), 'T3-T4', 'shoot-out winner advances to meet the bye team');

-- Finish both semis; the final appears.
update v2.matches set status = 'live' where bracket_round = 2;
select v2.adjust_score((select id from v2.matches where bracket_round = 2 and bracket_slot = 0), true, 1);
update v2.matches set status = 'finished' where bracket_round = 2 and bracket_slot = 0;
select is((select count(*)::int from v2.matches where bracket_round = 3), 0, 'no final until both semis are decided');
select v2.adjust_score((select id from v2.matches where bracket_round = 2 and bracket_slot = 1), false, 1);
update v2.matches set status = 'finished' where bracket_round = 2 and bracket_slot = 1;
select is((select h.name || '-' || a.name || ' ' || round_label from v2.matches m join v2.teams h on h.id = m.home_team_id
           join v2.teams a on a.id = m.away_team_id where bracket_round = 3), 'T1-T4 Final', 'the final is created automatically');
select throws_ok($$ select v2.generate_bracket((select id from v2.competition_editions), (select ids from seeds)) $$,
  'P0001', null, 'cannot redraw once fixtures exist');
reset role;
select is_empty($$ select 1 from v2.bracket_seeds b where not exists
  (select 1 from v2.entries e where e.edition_id = b.edition_id and e.team_id = b.team_id) $$, 'every seed is an entered team');

select * from finish();
rollback;
