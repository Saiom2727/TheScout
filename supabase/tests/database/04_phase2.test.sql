-- Phase 2: notifications, team invites, entry invites, friendlies, claim conflicts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alice@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'bob@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'cara@test.local');
create function pg_temp.login(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', u::text, true);
$$;
grant execute on function pg_temp.login(uuid) to authenticated;
create temporary table ids (k text primary key, v uuid);
grant all on ids to authenticated;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select v2.complete_onboarding('alice_p2', 'Alice', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'alice_team', (v2.create_team('Alice FC')).id;
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select v2.complete_onboarding('bob_p2', 'Bob', array['coach']::v2.person_role[], '1990-01-01');
insert into ids select 'bob_team', (v2.create_team('Bob United')).id;
select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
select v2.complete_onboarding('cara_p2', 'Cara', array['player']::v2.person_role[], '1990-01-01');

-- Team invites ---------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select throws_ok($$ select v2.invite_to_team((select v from ids where k = 'alice_team'), 'cara_p2') $$,
  '42501', null, 'only team admins can invite');
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select v2.invite_to_team((select v from ids where k = 'alice_team'), 'nobody_here') $$,
  'P0002', null, 'unknown handle is rejected');
insert into ids select 'inv1', v2.invite_to_team((select v from ids where k = 'alice_team'), '@cara_p2', 'player', 9);
select throws_ok($$ select v2.invite_to_team((select v from ids where k = 'alice_team'), 'cara_p2') $$,
  '23505', null, 'no duplicate open invite');
select is((select status::text from v2.team_memberships where id = (select v from ids where k = 'inv1')), 'invited',
  'invite row is created as invited');
select is((select count(*)::int from v2.notifications), 0, 'the inviter sees no notification of their own');

select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
select is((select kind from v2.notifications where ref_id = (select v from ids where k = 'inv1')), 'team_invite',
  'invitee gets a team_invite notification');
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select is_empty($$ select 1 from v2.notifications where recipient_id <> auth.uid() $$,
  'nobody can read someone else''s notifications');
select throws_ok($$ select v2.respond_team_invite((select v from ids where k = 'inv1'), true) $$,
  'P0001', null, 'only the invitee can answer');
select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
select lives_ok($$ select v2.respond_team_invite((select v from ids where k = 'inv1'), false) $$, 'invitee declines');
select is((select status::text from v2.team_memberships where id = (select v from ids where k = 'inv1')), 'declined',
  'decline keeps the row as declined');
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select is((select kind from v2.notifications order by created_at desc limit 1), 'team_invite_declined',
  'admin hears about the decline');
insert into ids select 'inv2', v2.invite_to_team((select v from ids where k = 'alice_team'), 'cara_p2', 'player', 9);
select isnt((select v from ids where k = 'inv2'), (select v from ids where k = 'inv1'), 're-invite is a new row');
select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
select v2.respond_team_invite((select v from ids where k = 'inv2'), true);
select is((select status::text || ' #' || jersey_number from v2.team_memberships where id = (select v from ids where k = 'inv2')),
  'active #9', 'accepting makes an active roster spot with the shirt number');
select v2.mark_notifications_read();
select is((select count(*)::int from v2.notifications where read_at is null), 0, 'mark all read');

-- Claim conflict (F2) ---------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into v2.team_memberships (team_id, display_name) values ((select v from ids where k = 'alice_team'), 'Cara (old spot)');
select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
select throws_ok($$ select v2.request_roster_claim((select id from v2.team_memberships where display_name = 'Cara (old spot)')) $$,
  'P0001', null, 'cannot claim a second spot on a team you are already on');

-- Entry invites ----------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select v2.create_competition('Alice Cup', '2026', 'groups');
insert into ids select 'ed', id from v2.competition_editions;
select throws_ok($$ select v2.invite_team_to_edition((select v from ids where k = 'ed'), (select v from ids where k = 'bob_team')) $$,
  '23514', null, 'groups competition needs a group on the invite');
insert into ids select 'ei', v2.invite_team_to_edition((select v from ids where k = 'ed'), (select v from ids where k = 'bob_team'), 'a');
select throws_ok($$ select v2.invite_team_to_edition((select v from ids where k = 'ed'), (select v from ids where k = 'bob_team'), 'A') $$,
  '23505', null, 'one open invite per team');
select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
select throws_ok($$ select v2.respond_entry_invite((select v from ids where k = 'ei'), true) $$,
  '42501', null, 'only the invited team''s admins can answer');
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select is((select kind from v2.notifications where ref_id = (select v from ids where k = 'ei')), 'entry_invite',
  'team admin gets an entry_invite notification');
select v2.respond_entry_invite((select v from ids where k = 'ei'), true);
select is((select group_label from v2.entries where team_id = (select v from ids where k = 'bob_team')), 'A',
  'accepting enters the team in the invited group');

-- Friendlies -------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'f1', v2.log_friendly((select v from ids where k = 'alice_team'), (select v from ids where k = 'bob_team'),
  null, true, now() - interval '2 hours', 'Park', 3, 1);
select is((select home_score || '-' || away_score || ' ' || status || ' ' || trust from v2.matches where id = (select v from ids where k = 'f1')),
  '3-1 finished pending', 'logged friendly: score from events, finished, pending');
select throws_ok($$ select v2.respond_friendly((select v from ids where k = 'f1'), true) $$,
  '42501', null, 'the logger cannot confirm their own result');
select throws_ok($$ select v2.log_friendly((select v from ids where k = 'bob_team'), null, 'X FC', true, null, null, 1, 0) $$,
  '42501', null, 'cannot log for a team you don''t run');
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select is((select kind from v2.notifications where match_id = (select v from ids where k = 'f1')), 'friendly_confirm',
  'opponent admins are asked to confirm');
select throws_ok($$ select v2.respond_friendly((select v from ids where k = 'f1'), false, '') $$,
  '22023', null, 'a dispute needs a reason');
select v2.respond_friendly((select v from ids where k = 'f1'), false, 'It was 2-1');
select is((select trust::text || ' / ' || dispute_reason from v2.matches where id = (select v from ids where k = 'f1')),
  'disputed / It was 2-1', 'dispute stores the reason');
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select v2.adjust_score((select v from ids where k = 'f1'), true, -1);
select v2.resubmit_friendly((select v from ids where k = 'f1'));
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select v2.respond_friendly((select v from ids where k = 'f1'), true);
select is((select home_score || '-' || away_score || ' ' || trust || ' ' || (locked_at is not null) from v2.matches where id = (select v from ids where k = 'f1')),
  '2-1 confirmed true', 'fixed, resubmitted and confirmed: locked');
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select v2.adjust_score((select v from ids where k = 'f1'), true, 1) $$,
  'P0001', null, 'a confirmed friendly is frozen, even for the team that logged it');

-- Name-only opponent: nobody can confirm it, and the logger doesn't manage it.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into ids select 'f2', v2.log_friendly((select v from ids where k = 'alice_team'), null, 'Sunday Ballers', false, null, null, 0, 2);
select is((select h.name || ' ' || m.home_score || '-' || m.away_score from v2.matches m join v2.teams h on h.id = m.home_team_id
           where m.id = (select v from ids where k = 'f2')), 'Sunday Ballers 2-0', 'name-only opponent is created as the home team');
select throws_ok($$ select v2.respond_friendly((select v from ids where k = 'f2'), true) $$,
  '42501', null, 'the logger does not manage the name-only opponent');

reset role;
select is((select count(*)::int from audit.match_log where action like 'friendly_%'), 5, 'friendly actions are audited');

select * from finish();
rollback;
