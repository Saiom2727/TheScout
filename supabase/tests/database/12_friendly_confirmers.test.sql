-- 0018 friendly_confirmers: one person running both teams can't remind (or confirm) themselves.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000012a01', 'om12@test.local'),
  ('00000000-0000-0000-0000-000000012b01', 'bro12@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;
create temporary table ids (k text primary key, v uuid);
grant all on ids to authenticated;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from ids where k = key $$;
grant execute on function pg_temp.id(text) to authenticated;
create function pg_temp.day_passes(m text) returns void language sql as $$
  update audit.match_log set at = at - interval '25 hours' where match_id = pg_temp.id(m)
$$;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000012b01');
select v2.complete_onboarding('bro_t12', 'Bro', array['coach']::v2.person_role[], '1990-01-01');
select pg_temp.login('00000000-0000-0000-0000-000000012a01');
select v2.complete_onboarding('om_t12', 'Om', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'ass', (v2.create_team('Twelve Ass FC')).id;
insert into ids select 'hyd', (v2.create_team('Twelve Hyd FC')).id;

-- Om runs both teams and logs the friendly.
insert into ids select 'f', v2.log_friendly(pg_temp.id('ass'), pg_temp.id('hyd'), null, true, null, null, 1, 0);
reset role;
select pg_temp.day_passes('f');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000012a01');
select is(v2.friendly_can_be_confirmed(pg_temp.id('f')), false, 'only the logger runs the other team: nobody can confirm');
select is(v2.friendly_next_reminder(pg_temp.id('f')), null, '… so no reminder button');
select throws_ok($$ select v2.remind_friendly(pg_temp.id('f')) $$, 'P0001',
  'Nobody else runs Twelve Hyd FC on The Scout, so there''s nobody to remind', '… and reminding is refused, not a silent success');
select throws_ok($$ select v2.respond_friendly(pg_temp.id('f'), true) $$, '42501', null,
  'the logger still can''t confirm their own result');

-- Om makes Bro an admin of the other team: now someone can confirm.
select v2.grant_team_access(pg_temp.id('hyd'), 'bro_t12', 'admin');
select is(v2.friendly_can_be_confirmed(pg_temp.id('f')), true, 'another admin of the other team can confirm');
select isnt(v2.remind_friendly(pg_temp.id('f')), null, 'the reminder is sent');
select pg_temp.login('00000000-0000-0000-0000-000000012b01');
select is((select count(*)::int from v2.notifications where kind = 'friendly_reminder' and match_id = pg_temp.id('f')),
  1, '… to that admin');
select lives_ok($$ select v2.respond_friendly(pg_temp.id('f'), true) $$, '… who can confirm it');

select * from finish();
rollback;
