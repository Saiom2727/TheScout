-- 0019 match_photos: squad and staff add, uploader or moderator deletes, 30 per match.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000013a01', 'owner13@test.local'),
  ('00000000-0000-0000-0000-000000013b01', 'player13@test.local'),
  ('00000000-0000-0000-0000-000000013c01', 'stranger13@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;
create temporary table ids (k text primary key, v uuid);
grant all on ids to authenticated, anon;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from ids where k = key $$;
grant execute on function pg_temp.id(text) to authenticated, anon;
-- "<match>/<uploader>/<n>.webp"
create function pg_temp.p(who uuid, n bigint) returns text language sql as $$
  select pg_temp.id('m')::text || '/' || who::text || '/' || (1700000000000 + n)::text || '.webp'
$$;
grant execute on function pg_temp.p(uuid, bigint) to authenticated;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000013b01');
select v2.complete_onboarding('player_t13', 'Player', array['player']::v2.person_role[], '1990-01-01');
select pg_temp.login('00000000-0000-0000-0000-000000013c01');
select v2.complete_onboarding('stranger_t13', 'Stranger', array['player']::v2.person_role[], '1990-01-01');
select pg_temp.login('00000000-0000-0000-0000-000000013a01');
select v2.complete_onboarding('owner_t13', 'Owner', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'home', (v2.create_team('Thirteen Home FC')).id;
insert into ids select 'away', (v2.create_team('Thirteen Away FC')).id;
insert into ids select 'm', v2.log_friendly(pg_temp.id('home'), pg_temp.id('away'), null, true, null, null, 2, 1);
reset role;
-- The player is in the away squad.
insert into v2.team_memberships (team_id, profile_id, display_name, status)
values (pg_temp.id('away'), '00000000-0000-0000-0000-000000013b01', 'Player', 'active');
set local role authenticated;

-- Rights
select pg_temp.login('00000000-0000-0000-0000-000000013c01');
select is((select (can_add, can_moderate)::text from v2.match_photo_rights(pg_temp.id('m'))), '(f,f)',
  'a stranger can''t add or moderate');
select pg_temp.login('00000000-0000-0000-0000-000000013b01');
select is((select (can_add, can_moderate)::text from v2.match_photo_rights(pg_temp.id('m'))), '(t,f)',
  'a squad player can add but not moderate');
select pg_temp.login('00000000-0000-0000-0000-000000013a01');
select is((select (can_add, can_moderate)::text from v2.match_photo_rights(pg_temp.id('m'))), '(t,t)',
  'a team admin can add and moderate');

-- Adding
select pg_temp.login('00000000-0000-0000-0000-000000013c01');
select throws_ok($$ insert into v2.match_photos (match_id, path, width, height)
  values (pg_temp.id('m'), pg_temp.p('00000000-0000-0000-0000-000000013c01', 1), 100, 100) $$,
  '42501', null, 'a stranger can''t add a photo');
select pg_temp.login('00000000-0000-0000-0000-000000013b01');
select lives_ok($$ insert into v2.match_photos (match_id, path, caption, width, height)
  values (pg_temp.id('m'), pg_temp.p('00000000-0000-0000-0000-000000013b01', 1), 'Kick-off', 1600, 900) $$,
  'a squad player adds a photo');
select is((select uploaded_by from v2.match_photos where match_id = pg_temp.id('m')),
  '00000000-0000-0000-0000-000000013b01'::uuid, '… recorded as theirs');
select throws_ok($$ insert into v2.match_photos (match_id, path, width, height)
  values (pg_temp.id('m'), pg_temp.p('00000000-0000-0000-0000-000000013a01', 2), 100, 100) $$,
  '42501', 'You can only add a photo you uploaded', 'can''t claim a file in someone else''s folder');
select throws_ok($$ insert into v2.match_photos (match_id, path, width, height)
  values (pg_temp.id('m'), gen_random_uuid()::text || '/00000000-0000-0000-0000-000000013b01/1700000000003.webp', 100, 100) $$,
  '23514', null, 'the path must be under this match');

-- Storage policies
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('v2-match-photos', pg_temp.p('00000000-0000-0000-0000-000000013b01', 1), '00000000-0000-0000-0000-000000013b01') $$,
  'a squad player uploads into their folder');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('v2-match-photos', pg_temp.p('00000000-0000-0000-0000-000000013a01', 9)) $$,
  '42501', null, '… but not into someone else''s');
select pg_temp.login('00000000-0000-0000-0000-000000013c01');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('v2-match-photos', pg_temp.p('00000000-0000-0000-0000-000000013c01', 1)) $$,
  '42501', null, 'a stranger can''t upload');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('v2-match-photos', 'not-a-uuid/00000000-0000-0000-0000-000000013c01/x.webp') $$,
  '42501', null, 'a malformed path is refused, not a cast error');

-- Reading
set local role anon;
select is((select count(*)::int from v2.match_photos where match_id = pg_temp.id('m')), 1, 'anyone can see the photos');
set local role authenticated;

-- Deleting
select pg_temp.login('00000000-0000-0000-0000-000000013c01');
delete from v2.match_photos where match_id = pg_temp.id('m');
select is((select count(*)::int from v2.match_photos where match_id = pg_temp.id('m')), 1, 'a stranger can''t delete it');
select pg_temp.login('00000000-0000-0000-0000-000000013a01');
delete from v2.match_photos where match_id = pg_temp.id('m');
select is((select count(*)::int from v2.match_photos where match_id = pg_temp.id('m')), 0, 'a team admin (moderator) can');

-- Limit
select pg_temp.login('00000000-0000-0000-0000-000000013b01');
select lives_ok($$ insert into v2.match_photos (match_id, path, width, height)
  select pg_temp.id('m'), pg_temp.p('00000000-0000-0000-0000-000000013b01', 100 + n), 100, 100
  from generate_series(1, 30) n $$, '30 photos fit');
select throws_ok($$ insert into v2.match_photos (match_id, path, width, height)
  values (pg_temp.id('m'), pg_temp.p('00000000-0000-0000-0000-000000013b01', 999), 100, 100) $$,
  'P0001', 'This match already has 30 photos', 'the 31st is refused');

select * from finish();
rollback;
