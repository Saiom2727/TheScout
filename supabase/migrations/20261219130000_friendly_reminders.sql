-- =====================================================================
-- The Scout V2 · 0017 · Remind the opponent to confirm a friendly
-- =====================================================================
-- The logging team's admins can nudge the other team's admins about a
-- friendly result that is still waiting for them ('pending'). It sends a
-- 'friendly_reminder' notification to the same people who got the
-- original 'friendly_confirm'.
--
-- At most one ask per match per 24 hours: logging or resubmitting the
-- result counts as an ask, so a reminder is possible a day later. Asks
-- are recorded in audit.match_log ('friendly_reminded').
-- =====================================================================

alter table v2.notifications drop constraint if exists notifications_kind_check;
alter table v2.notifications add constraint notifications_kind_check check (kind in (
  'team_invite', 'team_invite_accepted', 'team_invite_declined',
  'claim_request', 'claim_approved', 'claim_rejected',
  'entry_invite', 'entry_invite_accepted', 'entry_invite_declined',
  'friendly_confirm', 'friendly_confirmed', 'friendly_disputed', 'friendly_reminder',
  'team_access_granted', 'entry_joined',
  'entry_request', 'entry_request_accepted', 'entry_request_declined'));

-- When the opponent may next be asked (null: not a pending friendly).
create or replace function private.friendly_next_ask(p_match uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(max(l.at), m.created_at) + interval '24 hours'
    from v2.matches m
    left join audit.match_log l
      on l.match_id = m.id and l.action in ('friendly_logged', 'friendly_resubmitted', 'friendly_reminded')
   where m.id = p_match and m.kind = 'friendly' and m.logged_by_team is not null and m.trust = 'pending'
   group by m.id, m.created_at;
$$;
revoke execute on function private.friendly_next_ask(uuid) from public, anon, authenticated;

/** For the logging team's admins: when they can next send a reminder (null otherwise). */
create or replace function v2.friendly_next_reminder(p_match uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select private.friendly_next_ask(m.id)
    from v2.matches m
   where m.id = p_match and m.logged_by_team is not null and private.can_manage_team(m.logged_by_team);
$$;
revoke execute on function v2.friendly_next_reminder(uuid) from public, anon;
grant execute on function v2.friendly_next_reminder(uuid) to authenticated;

/** Send the reminder; returns when the next one is allowed. */
create or replace function v2.remind_friendly(p_match uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  m v2.matches;
  opp uuid;
  next_at timestamptz;
begin
  -- One reminder at a time per match (two admins tapping together).
  perform pg_advisory_xact_lock(hashtextextended('remind_friendly:' || p_match::text, 0));
  select * into m from v2.matches where id = p_match;
  if not found or m.kind <> 'friendly' or m.logged_by_team is null then
    raise exception 'Not a logged friendly' using errcode = 'P0001';
  end if;
  if not private.can_manage_team(m.logged_by_team) then
    raise exception 'Only the team that logged this result can send reminders' using errcode = '42501';
  end if;
  if m.trust <> 'pending' then
    raise exception 'This result was already answered' using errcode = 'P0001';
  end if;
  opp := case when m.logged_by_team = m.home_team_id then m.away_team_id else m.home_team_id end;
  if not exists (select 1 from private.team_admin_ids(opp) a where a is not null) then
    raise exception 'Nobody runs the other team on The Scout, so there''s nobody to remind' using errcode = 'P0001';
  end if;
  next_at := private.friendly_next_ask(p_match);
  if next_at > now() then
    raise exception 'They were asked recently. You can send a reminder after %',
      to_char(next_at at time zone coalesce(nullif(m.timezone, ''), 'UTC'), 'DD Mon HH24:MI')
      using errcode = 'P0001';
  end if;
  perform private.notify_team_admins(opp, 'friendly_reminder', p_match);
  insert into audit.match_log (match_id, action, actor_id) values (p_match, 'friendly_reminded', (select auth.uid()));
  return now() + interval '24 hours';
end;
$$;
revoke execute on function v2.remind_friendly(uuid) from public, anon;
grant execute on function v2.remind_friendly(uuid) to authenticated;
