-- Tournament logo and behind-the-scenes photos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000015a01', 'host15@test.local'),
  ('00000000-0000-0000-0000-000000015b01', 'helper15@test.local'),
  ('00000000-0000-0000-0000-000000015c01', 'stranger15@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;
create temporary table ids (k text primary key, v uuid);
grant all on ids to authenticated, anon;
create function pg_temp.id(key text) returns uuid language sql as $$ select v from ids where k = key $$;
grant execute on function pg_temp.id(text) to authenticated, anon;
-- "<edition>/<uploader>/<n>.webp"
create function pg_temp.p(who uuid, n bigint) returns text language sql as $$
  select pg_temp.id('e')::text || '/' || who::text || '/' || (1700000000000 + n)::text || '.webp'
$$;
grant execute on function pg_temp.p(uuid, bigint) to authenticated;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000015b01');
select v2.complete_onboarding('helper_t15', 'Helper', array['player']::v2.person_role[], '1990-01-01');
select pg_temp.login('00000000-0000-0000-0000-000000015c01');
select v2.complete_onboarding('stranger_t15', 'Stranger', array['player']::v2.person_role[], '1990-01-01');
select pg_temp.login('00000000-0000-0000-0000-000000015a01');
select v2.complete_onboarding('host_t15', 'Host', array['coach']::v2.person_role[], '1990-01-01');
select v2.create_competition('Photo Cup', '2026', 'league');
insert into ids select 'e', id from v2.competition_editions;
select v2.set_competition_staff(pg_temp.id('e'), 'helper_t15', 'scorekeeper');

-- Logo
select lives_ok($$ update v2.competition_editions set logo_path =
  '00000000-0000-0000-0000-000000015a01/tournament-1700000000000.png' where id = pg_temp.id('e') $$,
  'an organiser sets the tournament logo');
select throws_ok($$ update v2.competition_editions set logo_path =
  '00000000-0000-0000-0000-000000015b01/tournament-1700000000001.png' where id = pg_temp.id('e') $$,
  '42501', 'You can only use a picture you uploaded', 'it must be in their own folder');
select throws_ok($$ update v2.competition_editions set logo_path = '00000000-0000-0000-0000-000000015a01/logo.png' where id = pg_temp.id('e') $$,
  '23514', null, 'a malformed logo path is refused');
select pg_temp.login('00000000-0000-0000-0000-000000015c01');
update v2.competition_editions set logo_path =
  '00000000-0000-0000-0000-000000015c01/tournament-1700000000002.png' where id = pg_temp.id('e');
select is((select logo_path from v2.competition_editions where id = pg_temp.id('e')),
  '00000000-0000-0000-0000-000000015a01/tournament-1700000000000.png', 'a stranger can''t change the logo');

-- Rights
select is((select (can_add, can_moderate)::text from v2.edition_photo_rights(pg_temp.id('e'))), '(f,f)',
  'a stranger can''t add or moderate');
select pg_temp.login('00000000-0000-0000-0000-000000015b01');
select is((select (can_add, can_moderate)::text from v2.edition_photo_rights(pg_temp.id('e'))), '(t,f)',
  'a helper can add but not moderate');
select pg_temp.login('00000000-0000-0000-0000-000000015a01');
select is((select (can_add, can_moderate)::text from v2.edition_photo_rights(pg_temp.id('e'))), '(t,t)',
  'an organiser can add and moderate');

-- Adding
select pg_temp.login('00000000-0000-0000-0000-000000015c01');
select throws_ok($$ insert into v2.edition_photos (edition_id, path, width, height)
  values (pg_temp.id('e'), pg_temp.p('00000000-0000-0000-0000-000000015c01', 1), 100, 100) $$,
  '42501', null, 'a stranger can''t add a photo');
select pg_temp.login('00000000-0000-0000-0000-000000015b01');
select lives_ok($$ insert into v2.edition_photos (edition_id, path, caption, width, height)
  values (pg_temp.id('e'), pg_temp.p('00000000-0000-0000-0000-000000015b01', 1), 'Setting up', 1600, 900) $$,
  'a helper adds a photo');
select throws_ok($$ insert into v2.edition_photos (edition_id, path, width, height)
  values (pg_temp.id('e'), pg_temp.p('00000000-0000-0000-0000-000000015a01', 2), 100, 100) $$,
  '42501', 'You can only add a photo you uploaded', 'can''t claim a file in someone else''s folder');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('v2-tournament-photos', pg_temp.p('00000000-0000-0000-0000-000000015b01', 1), '00000000-0000-0000-0000-000000015b01') $$,
  'a helper uploads into their folder');
select pg_temp.login('00000000-0000-0000-0000-000000015c01');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('v2-tournament-photos', pg_temp.p('00000000-0000-0000-0000-000000015c01', 1)) $$,
  '42501', null, 'a stranger can''t upload');

-- Reading and deleting
set local role anon;
select is((select count(*)::int from v2.edition_photos where edition_id = pg_temp.id('e')), 1, 'anyone can see the photos');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000015c01');
delete from v2.edition_photos where edition_id = pg_temp.id('e');
select is((select count(*)::int from v2.edition_photos where edition_id = pg_temp.id('e')), 1, 'a stranger can''t delete it');
select pg_temp.login('00000000-0000-0000-0000-000000015a01');
delete from v2.edition_photos where edition_id = pg_temp.id('e');
select is((select count(*)::int from v2.edition_photos where edition_id = pg_temp.id('e')), 0, 'an organiser can');

-- Limit
select pg_temp.login('00000000-0000-0000-0000-000000015b01');
select lives_ok($$ insert into v2.edition_photos (edition_id, path, width, height)
  select pg_temp.id('e'), pg_temp.p('00000000-0000-0000-0000-000000015b01', 100 + n), 100, 100
  from generate_series(1, 60) n $$, '60 photos fit');
select throws_ok($$ insert into v2.edition_photos (edition_id, path, width, height)
  values (pg_temp.id('e'), pg_temp.p('00000000-0000-0000-0000-000000015b01', 999), 100, 100) $$,
  'P0001', 'This tournament already has 60 photos', 'the 61st is refused');

select * from finish();
rollback;
