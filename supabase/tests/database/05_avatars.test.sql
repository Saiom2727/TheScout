-- Profile photos: own-folder rule on actors.avatar_path and storage.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'dee@test.local'),
  ('00000000-0000-0000-0000-0000000000d2', 'eve@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000000d2');
select v2.complete_onboarding('eve_pic', 'Eve', array['player']::v2.person_role[], '1990-01-01');
select pg_temp.login('00000000-0000-0000-0000-0000000000d1');
select v2.complete_onboarding('dee_pic', 'Dee', array['player']::v2.person_role[], '1990-01-01');

select lives_ok($$ update v2.actors set avatar_path = '00000000-0000-0000-0000-0000000000d1/avatar-1733400000000.webp'
                   where handle = 'dee_pic' $$, 'can set a photo from your own folder');
select throws_ok($$ update v2.actors set avatar_path = '00000000-0000-0000-0000-0000000000d2/avatar-1733400000000.webp'
                    where handle = 'dee_pic' $$, '42501', null, 'cannot point at someone else''s file');
select is((select count(*)::int from v2.actors where handle = 'eve_pic' and avatar_path is null), 1,
  'other people''s profiles are untouched');
reset role;
select is((select public from storage.buckets where id = 'v2-avatars'), true, 'avatars bucket is public-read');
select * from finish();
rollback;
