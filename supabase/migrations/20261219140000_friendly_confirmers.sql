-- =====================================================================
-- The Scout V2 · 0018 · Only remind people who can actually confirm
-- =====================================================================
-- Bug (seen on the demo 2026-12-19): one person who runs both teams logged
-- a friendly, then sent a reminder. remind_friendly counted them as "the
-- other team's admin", reported success, and notified nobody: notify()
-- skips whoever acted, and respond_friendly never lets the logger confirm
-- their own result anyway.
--
-- Now "who can confirm" = the other team's admins minus whoever logged
-- the result (the same rule as respond_friendly). Reminders go only to
-- them, are refused when there's nobody besides the caller, and the match
-- page can say why a result can't be confirmed.
-- =====================================================================

-- People allowed to confirm or dispute a logged friendly.
create or replace function private.friendly_confirmers(p_match uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a
    from v2.matches m,
         private.team_admin_ids(case when m.logged_by_team = m.home_team_id then m.away_team_id
                                     else m.home_team_id end) a
   where m.id = p_match and m.kind = 'friendly' and m.logged_by_team is not null
     and a is not null and a is distinct from m.created_by;
$$;
revoke execute on function private.friendly_confirmers(uuid) from public, anon, authenticated;

/** Is there anyone who can confirm this friendly? (False when nobody runs the other team, or only its logger does.) */
create or replace function v2.friendly_can_be_confirmed(p_match uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.friendly_confirmers(p_match));
$$;
revoke execute on function v2.friendly_can_be_confirmed(uuid) from public;
grant execute on function v2.friendly_can_be_confirmed(uuid) to anon, authenticated;

-- Null also when nobody but the caller could receive the reminder.
create or replace function v2.friendly_next_reminder(p_match uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select private.friendly_next_ask(m.id)
    from v2.matches m
   where m.id = p_match and m.logged_by_team is not null and private.can_manage_team(m.logged_by_team)
     and exists (select 1 from private.friendly_confirmers(m.id) a where a <> (select auth.uid()));
$$;

create or replace function v2.remind_friendly(p_match uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  m v2.matches;
  opp_name text;
  next_at timestamptz;
begin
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
  if not exists (select 1 from private.friendly_confirmers(p_match) a where a <> (select auth.uid())) then
    select name into opp_name from v2.teams
     where id = case when m.logged_by_team = m.home_team_id then m.away_team_id else m.home_team_id end;
    raise exception 'Nobody else runs % on The Scout, so there''s nobody to remind', opp_name
      using errcode = 'P0001';
  end if;
  next_at := private.friendly_next_ask(p_match);
  if next_at > now() then
    raise exception 'They were asked recently. You can send a reminder after %',
      to_char(next_at at time zone coalesce(nullif(m.timezone, ''), 'UTC'), 'DD Mon HH24:MI')
      using errcode = 'P0001';
  end if;
  perform private.notify(a, 'friendly_reminder',
                         case when m.logged_by_team = m.home_team_id then m.away_team_id else m.home_team_id end,
                         p_match)
    from private.friendly_confirmers(p_match) a;
  insert into audit.match_log (match_id, action, actor_id) values (p_match, 'friendly_reminded', (select auth.uid()));
  return now() + interval '24 hours';
end;
$$;
