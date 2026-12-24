-- Undo and redraw of the knockout bracket.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'ub_host@test.local'),
  ('00000000-0000-0000-0000-0000000000f2', 'ub_other@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;

select pg_temp.login('00000000-0000-0000-0000-0000000000f1'); set local role authenticated;
select v2.complete_onboarding('ub_host', 'UB Host', array['coach']::v2.person_role[], '1990-01-01');
select v2.create_competition('Cup', '2026', 'knockout');
select v2.create_team('T' || i) from generate_series(1, 4) i;
insert into v2.entries (edition_id, team_id) select e.id, t.id from v2.competition_editions e, v2.teams t;
create temporary table seeds as select array_agg(id order by name) as ids from v2.teams;
create temporary table seeds_rev as select array_agg(id order by name desc) as ids from v2.teams;

select is(v2.generate_bracket((select id from v2.competition_editions), (select ids from seeds)), 2, 'bracket drawn: two semi-finals');
select is((select h.name || '-' || a.name from v2.matches m join v2.teams h on h.id = m.home_team_id join v2.teams a on a.id = m.away_team_id
           where bracket_round = 1 and bracket_slot = 0), 'T1-T4', 'seed 1 v seed 4');

-- Redraw with a different order
select is(v2.redraw_bracket((select id from v2.competition_editions), (select ids from seeds_rev)), 2, 'redraw creates the first round again');
select is((select h.name || '-' || a.name from v2.matches m join v2.teams h on h.id = m.home_team_id join v2.teams a on a.id = m.away_team_id
           where bracket_round = 1 and bracket_slot = 0), 'T4-T1', 'new seeding applies');
select is((select count(*)::int from v2.matches where bracket_round is not null), 2, 'no duplicate matches after a redraw');

-- Undo
select is(v2.reset_bracket((select id from v2.competition_editions)), 2, 'undo deletes both knockout matches');
select is((select bracket_size from v2.competition_editions), null, 'bracket size cleared');
select is((select count(*)::int from v2.bracket_seeds), 0, 'seeding cleared');

-- Once a knockout match has started, it can't be undone
select v2.generate_bracket((select id from v2.competition_editions), (select ids from seeds));
update v2.matches set status = 'live' where bracket_round = 1 and bracket_slot = 0;
select throws_ok($$ select v2.reset_bracket((select id from v2.competition_editions)) $$, 'P0001', null,
  'a started knockout match blocks undo');

-- Other users can't
select pg_temp.login('00000000-0000-0000-0000-0000000000f2');
select throws_ok($$ select v2.redraw_bracket((select id from v2.competition_editions), (select ids from seeds)) $$,
  '42501', null, 'only organisers can redraw');

select * from finish();
rollback;
