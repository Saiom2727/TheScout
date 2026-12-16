-- Competitions, matches, scoring, audit, feed, posts, messaging: behaviour + RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'org@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'keeper@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'minor@test.local'),
  ('00000000-0000-0000-0000-0000000000d1', 'rival@test.local');

create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;

-- Minor-protection tests need under-18 accounts (allowed outside India).
update private.app_settings set value = '13' where key = 'min_signup_age';

-- Setup (as each user)
select pg_temp.login('00000000-0000-0000-0000-0000000000a1'); set local role authenticated;
select v2.complete_onboarding('org_ana', 'Ana Organiser', array['coach']::v2.person_role[], '1990-01-01');
select v2.create_team('Riverside FC', 'RIV', '#2563eb');
select v2.create_team('Northside United', 'NOR', '#e11d48');
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
select v2.complete_onboarding('keeper_kai', 'Kai Keeper', array['referee']::v2.person_role[], '1992-01-01');
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000c1'); set local role authenticated;
select v2.complete_onboarding('mia_u16', 'Mia Junior', array['player']::v2.person_role[], current_date - 5800);
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000d1'); set local role authenticated;
select v2.complete_onboarding('rival_rob', 'Rob Rival', array['coach']::v2.person_role[], '1985-01-01');
select v2.create_team('Rival Rovers', 'ROV', '#000000');
reset role;

-- ---------- competition setup ----------
select pg_temp.login('00000000-0000-0000-0000-0000000000a1'); set local role authenticated;
select lives_ok($$ select v2.create_competition('Sunday League', '2026', 'league') $$, 'A creates a competition');
select is((select role::text from v2.competition_staff where profile_id = '00000000-0000-0000-0000-0000000000a1'), 'organizer',
  'creator becomes organiser');
select lives_ok($$ insert into v2.entries (edition_id, team_id)
  select e.id, t.id from v2.competition_editions e, v2.teams t where t.name in ('Riverside FC', 'Northside United') $$,
  'organiser enters two teams they manage');
select throws_ok($$ insert into v2.entries (edition_id, team_id)
  select e.id, t.id from v2.competition_editions e, v2.teams t where t.name = 'Rival Rovers' $$,
  '42501', null, 'organiser cannot enter a team they do not manage');
select lives_ok($$ insert into v2.matches (kind, edition_id, home_team_id, away_team_id, round_label)
  select 'competition', e.id, h.id, a.id, 'Matchday 1' from v2.competition_editions e, v2.teams h, v2.teams a
  where h.name = 'Riverside FC' and a.name = 'Northside United' $$, 'organiser schedules a match');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000d1'); set local role authenticated;
select throws_ok($$ insert into v2.matches (kind, edition_id, home_team_id, away_team_id)
  select 'competition', e.id, h.id, a.id from v2.competition_editions e, v2.teams h, v2.teams a
  where h.name = 'Riverside FC' and a.name = 'Northside United' $$, '42501', null, 'a stranger cannot schedule matches');
select throws_ok($$ select v2.set_competition_staff((select id from v2.competition_editions), 'rival_rob', 'organizer') $$,
  '42501', 'Not allowed', 'a stranger cannot make themselves an organiser');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000a1'); set local role authenticated;
select throws_ok($$ insert into v2.matches (kind, edition_id, home_team_id, away_team_id)
  select 'competition', e.id, h.id, a.id from v2.competition_editions e, v2.teams h, v2.teams a
  where h.name = 'Riverside FC' and a.name = 'Rival Rovers' $$, null, null, 'teams must be entered in the competition');
select lives_ok($$ select v2.set_competition_staff((select id from v2.competition_editions), 'keeper_kai', 'scorekeeper') $$,
  'organiser adds a scorekeeper by handle');
select lives_ok($$ insert into v2.team_memberships (team_id, display_name, jersey_number)
  select id, 'Striker Sam', 9 from v2.teams where name = 'Riverside FC' $$, 'roster spot for the scorer');
select lives_ok($$ insert into v2.team_memberships (team_id, display_name, jersey_number)
  select id, 'Winger Will', 7 from v2.teams where name = 'Riverside FC' $$, 'roster spot for the assister');
reset role;

-- ---------- scoring (RPC-only, events voided not deleted) ----------
select pg_temp.login('00000000-0000-0000-0000-0000000000d1'); set local role authenticated;
select throws_ok($$ select v2.log_event((select id from v2.matches), (select home_team_id from v2.matches), 'goal') $$,
  '42501', null, 'a stranger cannot log events');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000b1'); set local role authenticated;
select throws_ok($$ insert into v2.match_events (match_id, team_id, type) select id, home_team_id, 'goal' from v2.matches $$,
  '42501', null, 'events cannot be written directly, only via RPC');
update v2.matches set status = 'live';
select lives_ok($$ select v2.log_event((select id from v2.matches), (select home_team_id from v2.matches), 'goal',
  (select id from v2.team_memberships where display_name = 'Striker Sam'),
  (select id from v2.team_memberships where display_name = 'Winger Will'), 12,
  '11111111-1111-1111-1111-111111111111') $$, 'scorekeeper logs a goal with an assist');
select lives_ok($$ select v2.log_event((select id from v2.matches), (select home_team_id from v2.matches), 'goal',
  (select id from v2.team_memberships where display_name = 'Striker Sam'), null, 12,
  '11111111-1111-1111-1111-111111111111') $$, 'the same tap sent twice');
select is((select home_score || '-' || away_score from v2.matches), '1-0', 'a duplicate tap does not double the goal');
select lives_ok($$ select v2.log_event((select id from v2.matches), (select home_team_id from v2.matches), 'own_goal', null, null, 30) $$,
  'scorekeeper logs an own goal');
select is((select home_score || '-' || away_score from v2.matches), '1-1', 'own goal counts for the opponent');
select lives_ok($$ select v2.undo_last_event((select id from v2.matches)) $$, 'undo the last event');
select is((select home_score || '-' || away_score from v2.matches), '1-0', 'undo removes it from the score');
select is((select count(*)::int from v2.match_events where voided_at is not null), 1, 'undo voids, it does not delete');
select throws_ok($$ select v2.log_event((select id from v2.matches), (select away_team_id from v2.matches), 'goal',
  (select id from v2.team_memberships where display_name = 'Striker Sam')) $$,
  null, 'That player is not on this team''s roster', 'players must belong to the scoring team');
select is((select v2.adjust_score(id, false, 1) from v2.matches).away_score, 1, 'quick +1 logs an unattributed goal');
select is((select v2.adjust_score(id, false, -1) from v2.matches).away_score, 0, 'quick -1 voids it again');
select lives_ok($$ update v2.matches set status = 'finished' $$, 'scorekeeper sets full time');
select throws_ok($$ select v2.lock_match((select id from v2.matches), true) $$, '42501', null, 'a scorekeeper cannot lock');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000a1'); set local role authenticated;
select lives_ok($$ select v2.lock_match((select id from v2.matches), true) $$, 'organiser locks the result');
select is((select trust::text from v2.matches), 'verified', 'locked result is verified');
select throws_ok($$ select v2.log_event((select id from v2.matches), (select home_team_id from v2.matches), 'goal') $$,
  'P0001', null, 'a locked match is frozen');
reset role;

select is((select count(*)::int from audit.match_event_history), 5, 'every event change (goal, own goal, undo, +1, -1) is in the audit history');
select is((select actor_id from audit.match_event_history order by id limit 1), '00000000-0000-0000-0000-0000000000b1'::uuid,
  'history records who made the change');
select is((select count(*)::int from v2.posts where kind = 'activity'), 1, 'full time creates one activity post');
select is((select count(*)::int from audit.match_log where action = 'lock'), 1, 'locking is logged');

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select throws_ok($$ select * from audit.match_event_history $$, '42501', null, 'audit history is not readable by users');
reset role;

-- ---------- posts & feed ----------
select pg_temp.login('00000000-0000-0000-0000-0000000000d1'); set local role authenticated;
select lives_ok($$ insert into v2.posts (author_actor_id, body) values ((select actor_id from v2.profiles where id = auth.uid()), 'Big game Sunday!') $$,
  'a person posts as themselves');
select throws_ok($$ insert into v2.posts (author_actor_id, body)
  select o.actor_id, 'Impersonation' from v2.organizations o join v2.teams t on t.org_id = o.id where t.name = 'Riverside FC' $$,
  '42501', null, 'cannot post as an org without permission');
select lives_ok($$ insert into v2.post_likes (post_id) select id from v2.posts where kind = 'activity' $$, 'likes a post');
select lives_ok($$ insert into v2.post_comments (post_id, body) select id, 'Great result' from v2.posts where kind = 'activity' $$, 'comments');
select is((select like_count || '/' || comment_count || '/' || liked_by_me from v2.feed('all') where kind = 'activity'), '1/1/true',
  'feed returns counts and liked_by_me');
insert into v2.follows (follower_profile_id, followee_actor_id)
  select auth.uid(), o.actor_id from v2.organizations o join v2.teams t on t.org_id = o.id where t.name = 'Northside United';
select is((select array_agg(kind::text order by kind)::text from v2.feed('home')), '{post,activity}',
  'home feed: own post + result of a followed team (away side)');
reset role;

-- ---------- messaging ----------
select pg_temp.login('00000000-0000-0000-0000-0000000000d1'); set local role authenticated;
select throws_ok($$ select v2.start_direct_conversation('00000000-0000-0000-0000-0000000000c1') $$,
  '42501', 'This person only accepts messages from people they follow', 'adults cannot cold-message under-18s');
select lives_ok($$ select v2.start_direct_conversation('00000000-0000-0000-0000-0000000000a1') $$, 'adults can message adults');
select lives_ok($$ insert into v2.messages (conversation_id, body) select conversation_id, 'Hi Ana' from v2.conversation_members limit 1 $$,
  'member sends a message');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000c1'); set local role authenticated;
select is((select count(*)::int from v2.messages), 0, 'non-members cannot read the conversation');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000a1'); set local role authenticated;
select is((select unread || ':' || other_handle from v2.my_conversations()), '1:rival_rob', 'recipient sees 1 unread from rival_rob');
reset role;

select * from finish();
rollback;
