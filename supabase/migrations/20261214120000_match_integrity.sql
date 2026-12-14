-- =====================================================================
-- The Scout V2 · 0013 · Match integrity (KI-133 … KI-143)
-- =====================================================================
-- Fixes from the 2026-12-11 logic scenario run. The database now refuses
-- results that can't happen in a real match:
--   * Discipline: a sent-off player (red card, or second yellow) can't
--     score, assist, take a penalty, get more cards or be Player of the
--     Match after the sending-off. A second yellow needs a first one; a
--     plain yellow can't be given twice. A late-logged sending-off can't
--     come before that player's later events.
--   * Events only on live or finished matches. Cancelling or postponing a
--     match voids its events; a match with events can't go back to
--     "scheduled". Nothing changes in a concluded tournament, and a
--     tournament can't be concluded while a match is live.
--   * Knockouts: once the next round exists, a result can't be re-opened or
--     changed so that the other team goes through. A finished knockout can't
--     be left level without a shoot-out winner. Shoot-outs are only for
--     knockout matches that ended level. Concurrent full-time on both
--     semi-finals now always creates the final (edition row lock).
--   * Friendlies: while a logged friendly waits for confirmation, only the
--     team that logged it can change it. log_friendly takes a client request
--     id, so a double tap stores one friendly.
--   * Rosters: only active players can be named in new events, and one
--     person can't play for both sides of a match.
--   * Minutes: no later than the match length (+ extra time for knockouts)
--     plus 15 minutes of stoppage time, in tournament matches.
--   * Kick-off: a match can't go live or finish more than a day before its
--     kick-off time.
--   * Tournament set-up: a team that has played can't be removed (its unplayed
--     fixtures go with it if it hasn't); format can't change once fixtures
--     exist; draw points can't beat win points; group matches are within one
--     group; a team can't change group after playing; a team can't have two
--     tournament matches at the same kick-off; group results are final once the
--     knockout stage is drawn.
--   * Races: events on one match are written one at a time (match row lock),
--     so concurrent taps keep the score right; one Player of the Match per
--     match (unique index); two "-1" taps at once remove two goals.
-- Data: duplicate non-voided Player of the Match events (if any) are voided,
-- keeping the earliest, so the unique index can be built.
-- =====================================================================

-- ---------------------------------------------------------------- helpers

-- Who won a finished match (shoot-out included). Null if not finished or level.
create or replace function private.match_winner(m v2.matches)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when m.status <> 'finished' then null
    when m.home_score > m.away_score then m.home_team_id
    when m.away_score > m.home_score then m.away_team_id
    when m.home_pens is not null and m.home_pens > m.away_pens then m.home_team_id
    when m.home_pens is not null and m.away_pens > m.home_pens then m.away_team_id
  end;
$$;
revoke execute on function private.match_winner(v2.matches) from public, anon, authenticated;

-- ---------------------------------------------------------------- matches

create or replace function private.validate_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ed v2.competition_editions;
  ko boolean;
  result_changed boolean;
  pens_changed boolean;
  home_group text;
  away_group text;
begin
  if new.edition_id is not null then
    select * into ed from v2.competition_editions where id = new.edition_id;
  end if;
  ko := new.bracket_round is not null or coalesce(ed.format = 'knockout', false);
  pens_changed := tg_op = 'INSERT'
    or new.home_pens is distinct from old.home_pens or new.away_pens is distinct from old.away_pens;
  result_changed := tg_op = 'INSERT' or pens_changed
    or new.status <> old.status or new.home_score <> old.home_score or new.away_score <> old.away_score;

  if new.kind = 'competition' and (
       not exists (select 1 from v2.entries where edition_id = new.edition_id and team_id = new.home_team_id)
    or not exists (select 1 from v2.entries where edition_id = new.edition_id and team_id = new.away_team_id)
  ) then
    raise exception 'Both teams must be entered in this competition' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' and old.locked_at is not null and new.locked_at is not null
     and (new.status <> old.status or pens_changed) then
    raise exception 'This result is locked. Ask the organiser to unlock it.' using errcode = 'P0001';
  end if;

  -- Concluded tournaments are frozen until the organiser re-opens them.
  if ed.concluded_at is not null and (
       tg_op = 'INSERT' or result_changed or new.kickoff_at is distinct from old.kickoff_at
    or new.home_team_id <> old.home_team_id or new.away_team_id <> old.away_team_id) then
    raise exception 'This tournament is concluded. Re-open it to change fixtures or results.' using errcode = 'P0001';
  end if;

  -- A match can't start or finish long before its kick-off.
  if new.status in ('live', 'finished') and new.kickoff_at > now() + interval '1 day'
     and (tg_op = 'INSERT' or new.status <> old.status or new.kickoff_at is distinct from old.kickoff_at) then
    raise exception 'This match kicks off on %. Change the kick-off time before starting it.',
      to_char(new.kickoff_at at time zone new.timezone, 'DD Mon YYYY HH24:MI') using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' and new.status <> old.status and new.status = 'scheduled'
     and exists (select 1 from v2.match_events where match_id = new.id and voided_at is null) then
    raise exception 'This match has events logged. Undo them first, or mark it postponed or cancelled.'
      using errcode = 'P0001';
  end if;

  -- Shoot-outs: knockout matches that ended level only. A score correction
  -- that breaks the tie clears the shoot-out.
  if new.home_pens is not null and (pens_changed or result_changed) then
    if not ko then
      raise exception 'Penalty shoot-outs are only for knockout matches' using errcode = '23514';
    end if;
    if new.home_score <> new.away_score then
      if tg_op = 'UPDATE' and not pens_changed then
        new.home_pens := null;
        new.away_pens := null;
      else
        raise exception 'A shoot-out only happens when the match ends level' using errcode = '23514';
      end if;
    elsif new.home_pens = new.away_pens then
      raise exception 'A shoot-out needs a winner' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'UPDATE' and result_changed then
    -- Bracket: the next round was drawn from this result.
    if old.bracket_round is not null and exists (
      select 1 from v2.matches
       where edition_id = old.edition_id and bracket_round = old.bracket_round + 1
         and bracket_slot = old.bracket_slot / 2
    ) then
      if old.status = 'finished' and new.status <> 'finished' then
        raise exception 'The next round was already drawn from this result, so it can''t be re-opened.'
          using errcode = 'P0001';
      end if;
      if private.match_winner(new) is distinct from private.match_winner(old) then
        raise exception 'That would change who went through, and the next round already exists.'
          using errcode = 'P0001';
      end if;
    end if;
    -- Group stage: the knockout stage was drawn from these tables.
    if ed.format = 'groups' and new.bracket_round is null and exists (
      select 1 from v2.matches where edition_id = new.edition_id and bracket_round is not null
    ) then
      raise exception 'The knockout stage has been drawn, so group results are final.' using errcode = 'P0001';
    end if;
  end if;

  if new.status = 'finished' and ko and result_changed and new.home_score = new.away_score
     and (new.home_pens is null or new.home_pens = new.away_pens) then
    raise exception 'A knockout match can’t end level: add the penalty shoot-out score first' using errcode = '23514';
  end if;

  -- Group matches are played inside one group.
  if ed.format = 'groups' and new.bracket_round is null and (
       tg_op = 'INSERT' or new.home_team_id <> old.home_team_id or new.away_team_id <> old.away_team_id) then
    select group_label into home_group from v2.entries where edition_id = new.edition_id and team_id = new.home_team_id;
    select group_label into away_group from v2.entries where edition_id = new.edition_id and team_id = new.away_team_id;
    if home_group is distinct from away_group then
      raise exception 'Group matches are between teams in the same group' using errcode = '23514';
    end if;
  end if;

  -- One tournament match per team per kick-off. (Logged friendlies only
  -- carry a date, saved as midday, so they're left out.)
  if new.kind = 'competition' and new.kickoff_at is not null and new.status <> 'cancelled' and (
       tg_op = 'INSERT' or new.kickoff_at is distinct from old.kickoff_at or old.status = 'cancelled'
    or new.home_team_id <> old.home_team_id or new.away_team_id <> old.away_team_id)
     and exists (
       select 1 from v2.matches o
        where o.id <> new.id and o.kind = 'competition' and o.status <> 'cancelled'
          and o.kickoff_at = new.kickoff_at
          and (o.home_team_id in (new.home_team_id, new.away_team_id)
            or o.away_team_id in (new.home_team_id, new.away_team_id))
     ) then
    raise exception 'One of these teams already has a match at that kick-off time' using errcode = '23514';
  end if;

  if new.status = 'finished' and (tg_op = 'INSERT' or old.status <> 'finished') then
    new.finalized_at := now();
  elsif new.status <> 'finished' then
    new.finalized_at := null;
    if new.locked_at is null then new.trust := 'pending'; end if;
  end if;
  return new;
end;
$$;

-- Cancelling or postponing a match voids its events, so its goals stop
-- counting everywhere (scores, tables, stats, careers). The events are kept,
-- voided, for the audit trail.
create or replace function private.void_events_when_called_off()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('cancelled', 'postponed') and old.status in ('live', 'finished') then
    update v2.match_events set voided_at = now(), voided_by = (select auth.uid())
     where match_id = new.id and voided_at is null;
  end if;
  return null;
end;
$$;
revoke execute on function private.void_events_when_called_off() from public, anon, authenticated;
drop trigger if exists matches_void_when_called_off on v2.matches;
create trigger matches_void_when_called_off after update of status on v2.matches
  for each row execute function private.void_events_when_called_off();

-- ---------------------------------------------------------------- events

create or replace function private.validate_match_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m v2.matches;
  ed v2.competition_editions;
  mem v2.team_memberships;
  ast v2.team_memberships;
  max_minute int;
  p uuid;
  pname text;
  clash v2.match_events;
begin
  -- Lock the match: events on one match are written one at a time, so the
  -- cached score and the checks below always see the other scorer's events.
  select * into m from v2.matches where id = new.match_id for no key update;
  if m.locked_at is not null then
    raise exception 'This result is locked. Ask the organiser to unlock it.' using errcode = 'P0001';
  end if;
  if m.edition_id is not null then
    select * into ed from v2.competition_editions where id = m.edition_id;
    if ed.concluded_at is not null then
      raise exception 'This tournament is concluded. Re-open it to change results.' using errcode = 'P0001';
    end if;
  end if;
  -- Voiding (undo) needs nothing else.
  if tg_op = 'UPDATE' and new.voided_at is not null then
    return new;
  end if;

  if m.status not in ('live', 'finished') then
    raise exception 'Start the match (set it live) before logging events' using errcode = 'P0001';
  end if;
  if new.team_id not in (m.home_team_id, m.away_team_id) then
    raise exception 'That team is not playing in this match' using errcode = '23514';
  end if;

  if new.membership_id is not null then
    select * into mem from v2.team_memberships where id = new.membership_id;
    if not found or mem.team_id <> new.team_id or mem.role <> 'player' then
      raise exception 'That player is not on this team''s roster' using errcode = '23514';
    end if;
    if mem.status <> 'active' and (tg_op = 'INSERT' or new.membership_id is distinct from old.membership_id) then
      raise exception '% is not an active player on this team''s roster', mem.display_name using errcode = '23514';
    end if;
  end if;
  if new.assist_membership_id is not null then
    select * into ast from v2.team_memberships where id = new.assist_membership_id;
    if not found or ast.team_id <> new.team_id or ast.role <> 'player' then
      raise exception 'The assisting player is not on this team''s roster' using errcode = '23514';
    end if;
    if ast.status <> 'active'
       and (tg_op = 'INSERT' or new.assist_membership_id is distinct from old.assist_membership_id) then
      raise exception '% is not an active player on this team''s roster', ast.display_name using errcode = '23514';
    end if;
  end if;

  -- Tournament matches: no minute past full time (+ extra time in knockouts)
  -- plus 15 minutes of stoppage time.
  if new.minute is not null and ed.id is not null then
    max_minute := least(150, ed.match_minutes + 15
      + case when m.bracket_round is not null or ed.format = 'knockout' then ed.match_minutes / 3 else 0 end);
    if new.minute > max_minute then
      raise exception 'Minute % is after the end of this match (latest %′)', new.minute, max_minute
        using errcode = '22023';
    end if;
  end if;

  -- Each player named in the event: discipline and the other side.
  foreach p in array array_remove(array[new.membership_id, new.assist_membership_id], null) loop
    select display_name into pname from v2.team_memberships where id = p;

    -- Same person on the other side of this match?
    if exists (
      select 1 from v2.match_events e
        join v2.team_memberships t on t.id in (e.membership_id, e.assist_membership_id)
       where e.match_id = new.match_id and e.voided_at is null and e.id <> new.id and e.team_id <> new.team_id
         and t.profile_id is not null
         and t.profile_id = (select profile_id from v2.team_memberships where id = p)
    ) then
      raise exception '% already plays for the other team in this match', pname using errcode = '23514';
    end if;

    -- Already sent off before this event?
    select * into clash from v2.match_events e
     where e.match_id = new.match_id and e.voided_at is null and e.id <> new.id
       and e.membership_id = p and e.type in ('red_card', 'second_yellow')
       and (e.minute is null or new.minute is null or e.minute <= new.minute)
     order by e.seq limit 1;
    if found then
      raise exception '% was sent off%, so can''t be part of this', pname,
        coalesce(' at ' || clash.minute || '′', '') using errcode = '23514';
    end if;
  end loop;

  if new.type = 'motm' and exists (
    select 1 from v2.match_events e
     where e.match_id = new.match_id and e.type = 'motm' and e.voided_at is null and e.id <> new.id
  ) then
    raise exception 'Player of the match is already chosen. Undo it first.' using errcode = 'P0001';
  end if;

  if new.membership_id is not null then
    -- A sending-off can't come before that player's later events.
    if new.type in ('red_card', 'second_yellow') then
      select * into clash from v2.match_events e
       where e.match_id = new.match_id and e.voided_at is null and e.id <> new.id
         and new.membership_id in (e.membership_id, e.assist_membership_id)
         and (e.type = 'motm' or (e.minute is not null and new.minute is not null and e.minute > new.minute))
       order by e.seq limit 1;
      if found then
        raise exception '% has a later event in this match (%), so can''t be sent off at that point',
          pname, replace(clash.type::text, '_', ' ') || coalesce(' at ' || clash.minute || '′', '')
          using errcode = '23514';
      end if;
    end if;
    if new.type = 'yellow_card' and exists (
      select 1 from v2.match_events e
       where e.match_id = new.match_id and e.voided_at is null and e.id <> new.id
         and e.membership_id = new.membership_id and e.type = 'yellow_card'
    ) then
      raise exception '% is already booked: log a second yellow instead', pname using errcode = '23514';
    end if;
    if new.type = 'second_yellow' and not exists (
      select 1 from v2.match_events e
       where e.match_id = new.match_id and e.voided_at is null and e.id <> new.id
         and e.membership_id = new.membership_id and e.type = 'yellow_card'
         and (e.minute is null or new.minute is null or e.minute <= new.minute)
    ) then
      raise exception 'A second yellow needs a first yellow for % earlier in the match', pname using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

-- log_event: fill in a placeholder goal in one statement, so the score
-- never passes through a wrong value (AFTER triggers run once both rows changed).
create or replace function v2.log_event(
  p_match uuid,
  p_team uuid,
  p_type text,
  p_membership uuid default null,
  p_assist uuid default null,
  p_minute integer default null,
  p_client_event_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing uuid;
  new_id uuid;
  m v2.matches;
  beneficiary uuid;
  placeholder uuid;
begin
  if not private.can_score_match(p_match) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_client_event_id is not null then
    select id into existing from v2.match_events where match_id = p_match and client_event_id = p_client_event_id;
    if existing is not null then return existing; end if; -- duplicate tap / retry
  end if;
  if p_type = 'motm' and exists (
    select 1 from v2.match_events where match_id = p_match and type::text = 'motm' and voided_at is null
  ) then
    raise exception 'Player of the match is already chosen. Undo it first.' using errcode = 'P0001';
  end if;
  if p_assist is not null and (p_type <> 'goal' or p_assist = p_membership) then
    raise exception 'Assists only go with a goal, by a different player' using errcode = '22023';
  end if;
  if p_minute is not null and (p_minute < 0 or p_minute > 150) then
    raise exception 'Minute must be between 0 and 150' using errcode = '22023';
  end if;

  -- After full time the score is already known: a goal fills in one of
  -- the side's unknown goals (oldest first, ones without a minute first).
  select * into m from v2.matches where id = p_match;
  if p_type in ('goal', 'penalty_goal', 'own_goal') and m.status = 'finished' then
    beneficiary := case
      when p_type <> 'own_goal' then p_team
      when p_team = m.home_team_id then m.away_team_id
      else m.home_team_id end;
    select id into placeholder from v2.match_events
     where match_id = p_match and team_id = beneficiary and type = 'goal'
       and membership_id is null and assist_membership_id is null and voided_at is null
     order by (minute is not null), seq
     limit 1;
  end if;

  if placeholder is null then
    insert into v2.match_events (match_id, team_id, membership_id, assist_membership_id, type, minute,
                                 client_event_id, created_by)
    values (p_match, p_team, p_membership, p_assist, p_type::v2.event_type, p_minute,
            p_client_event_id, (select auth.uid()))
    on conflict (match_id, client_event_id) where client_event_id is not null do nothing
    returning id into new_id;
  else
    with ins as (
      insert into v2.match_events (match_id, team_id, membership_id, assist_membership_id, type, minute,
                                   client_event_id, created_by, replaces_event)
      values (p_match, p_team, p_membership, p_assist, p_type::v2.event_type, p_minute,
              p_client_event_id, (select auth.uid()), placeholder)
      on conflict (match_id, client_event_id) where client_event_id is not null do nothing
      returning id
    ), gone as (
      update v2.match_events set voided_at = now(), voided_by = (select auth.uid())
       where id = placeholder and exists (select 1 from ins)
      returning id
    )
    select ins.id into new_id from ins;
  end if;
  if new_id is null then
    select id into new_id from v2.match_events where match_id = p_match and client_event_id = p_client_event_id;
  end if;
  return new_id;
end;
$$;

-- void_event: undo an event and bring back the placeholder it replaced, in
-- one statement (same reason as log_event).
create or replace function v2.void_event(p_event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare ev v2.match_events;
begin
  select * into ev from v2.match_events where id = p_event;
  if not found or not private.can_score_match(ev.match_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if ev.voided_at is null then
    update v2.match_events set
      voided_at = case when id = p_event then now() end,
      voided_by = case when id = p_event then (select auth.uid()) end
     where id = p_event
        or (ev.replaces_event is not null and id = ev.replaces_event and voided_at is not null);
  end if;
end;
$$;

-- adjust_score: two "-1" taps at the same moment remove two goals.
create or replace function v2.adjust_score(p_match uuid, p_home boolean, p_delta integer)
returns v2.matches
language plpgsql
security definer
set search_path = ''
as $$
declare
  m v2.matches;
  side uuid;
  target uuid;
  result v2.matches;
begin
  if p_delta not in (-1, 1) then raise exception 'Delta must be ±1' using errcode = '22023'; end if;
  if not private.can_score_match(p_match) then raise exception 'Not allowed' using errcode = '42501'; end if;
  -- Wait for any other scorer on this match, then pick the goal to remove.
  select * into m from v2.matches where id = p_match for no key update;
  side := case when p_home then m.home_team_id else m.away_team_id end;
  if p_delta = 1 then
    insert into v2.match_events (match_id, team_id, type, created_by) values (p_match, side, 'goal', (select auth.uid()));
  else
    select id into target from v2.match_events
     where match_id = p_match and team_id = side and type = 'goal' and membership_id is null and voided_at is null
     order by seq desc limit 1
     for update skip locked;
    if target is null then
      raise exception 'No unattributed goal to remove: undo the specific goal in the timeline' using errcode = 'P0001';
    end if;
    perform v2.void_event(target);
  end if;
  select * into result from v2.matches where id = p_match;
  return result;
end;
$$;

-- One Player of the Match per match, even under concurrent taps.
alter table v2.match_events disable trigger match_events_validate;
update v2.match_events e set voided_at = now()
 where e.type = 'motm' and e.voided_at is null
   and exists (select 1 from v2.match_events o
                where o.match_id = e.match_id and o.type = 'motm' and o.voided_at is null and o.seq < e.seq);
alter table v2.match_events enable trigger match_events_validate;
create unique index if not exists match_events_one_motm on v2.match_events (match_id)
  where type = 'motm' and voided_at is null;

-- ---------------------------------------------------------------- scoring rights

-- A logged friendly belongs to the team that logged it: the opponent confirms
-- or disputes, but can't edit it.
create or replace function private.can_score_match(p_match uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from v2.matches m
    where m.id = p_match
      and (
        (m.edition_id is not null and private.is_edition_staff(m.edition_id))
        or (m.kind <> 'competition' and exists (
              select 1 from v2.teams t
              where t.id in (m.home_team_id, m.away_team_id)
                and (m.logged_by_team is null or t.id = m.logged_by_team)
                and private.has_org_permission(t.org_id, 'match.score_own')))
      )
  );
$$;

-- ---------------------------------------------------------------- bracket

-- Lock the edition so two results finishing at the same moment can't both
-- miss each other: the second one waits and then sees the first.
create or replace function private.advance_bracket(p_edition uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  size int;
  rounds int;
  r int;
  k int;
  home uuid;
  away uuid;
  tz text;
  created int := 0;
begin
  perform 1 from v2.competition_editions where id = p_edition for update;
  select bracket_size, timezone into size, tz from v2.competition_editions where id = p_edition;
  if size is null then return 0; end if;
  rounds := round(log(2, size))::int;
  for r in 1 .. rounds loop
    for k in 0 .. (size / (2 ^ r)::int) - 1 loop
      if exists (select 1 from v2.matches where edition_id = p_edition and bracket_round = r and bracket_slot = k) then
        continue;
      end if;
      if r = 1 then
        select team_id into home from v2.bracket_seeds where edition_id = p_edition and seed = k + 1;
        select team_id into away from v2.bracket_seeds where edition_id = p_edition and seed = size - k;
      else
        home := private.bracket_winner(p_edition, r - 1, 2 * k);
        away := private.bracket_winner(p_edition, r - 1, 2 * k + 1);
      end if;
      if home is not null and away is not null then
        insert into v2.matches (kind, edition_id, home_team_id, away_team_id, round_label, timezone,
                                bracket_round, bracket_slot, created_by)
        values ('competition', p_edition, home, away, private.bracket_round_label(r, size), tz,
                r, k, (select auth.uid()));
        created := created + 1;
      end if;
    end loop;
  end loop;
  return created;
end;
$$;

-- ---------------------------------------------------------------- friendlies

alter table v2.matches add column if not exists client_request_id uuid;
create unique index if not exists matches_client_request_uq on v2.matches (created_by, client_request_id)
  where client_request_id is not null;

drop function if exists v2.log_friendly(uuid, uuid, text, boolean, timestamptz, text, integer, integer, text);
create or replace function v2.log_friendly(
  p_my_team uuid,
  p_opponent uuid,
  p_opponent_name text,
  p_my_home boolean,
  p_kickoff timestamptz,
  p_venue text,
  p_my_score integer,
  p_their_score integer,
  p_timezone text default 'UTC',
  p_client_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  opp uuid := p_opponent;
  my_org uuid;
  new_actor uuid;
  new_org uuid;
  mid uuid;
  i int;
begin
  select org_id into my_org from v2.teams where id = p_my_team;
  if my_org is null or not private.has_org_permission(my_org, 'match.score_own') then
    raise exception 'You can only log results for teams you run' using errcode = '42501';
  end if;
  -- Double tap / retry: same request id => same friendly.
  if p_client_request_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_client_request_id::text, 0));
    select id into mid from v2.matches where created_by = uid and client_request_id = p_client_request_id;
    if mid is not null then return mid; end if;
  end if;
  if p_my_score is null or p_their_score is null or p_my_score not between 0 and 99 or p_their_score not between 0 and 99 then
    raise exception 'Enter both scores (0–99)' using errcode = '22023';
  end if;
  if p_kickoff is not null and p_kickoff > now() + interval '1 day' then
    raise exception 'You can only log matches that have been played' using errcode = '22023';
  end if;
  if opp is null then
    if char_length(btrim(coalesce(p_opponent_name, ''))) < 2 then
      raise exception 'Name the opponent' using errcode = '22023';
    end if;
    select id into opp from v2.teams where lower(btrim(name)) = lower(btrim(p_opponent_name));
  end if;
  if opp is null then
    -- Unclaimed opponent: an organisation with no members (nobody can confirm for it yet).
    insert into v2.actors (kind, handle, display_name)
    values ('organization', private.unique_handle(p_opponent_name), left(btrim(p_opponent_name), 60))
    returning id into new_actor;
    insert into v2.organizations (actor_id, kind, created_by)
    values (new_actor, 'community', uid) returning id into new_org;
    insert into v2.teams (org_id, slug, name, kind, created_by)
    values (new_org, private.unique_slug(p_opponent_name, 'teams'), left(btrim(p_opponent_name), 60), 'community', uid)
    returning id into opp;
  end if;
  if opp = p_my_team then raise exception 'Pick a different opponent' using errcode = '22023'; end if;

  insert into v2.matches (kind, home_team_id, away_team_id, kickoff_at, timezone, venue, status,
                          logged_by_team, created_by, client_request_id)
  values ('friendly',
          case when p_my_home then p_my_team else opp end,
          case when p_my_home then opp else p_my_team end,
          coalesce(p_kickoff, now()), coalesce(nullif(p_timezone, ''), 'UTC'), nullif(btrim(p_venue), ''),
          'finished', p_my_team, uid, p_client_request_id)
  returning id into mid;

  for i in 1 .. p_my_score loop
    insert into v2.match_events (match_id, team_id, type, created_by) values (mid, p_my_team, 'goal', uid);
  end loop;
  for i in 1 .. p_their_score loop
    insert into v2.match_events (match_id, team_id, type, created_by) values (mid, opp, 'goal', uid);
  end loop;

  -- Teams not on The Scout have no admins, so nobody is asked to confirm.
  perform private.notify_team_admins(opp, 'friendly_confirm', mid);
  insert into audit.match_log (match_id, action, actor_id) values (mid, 'friendly_logged', uid);
  return mid;
end;
$$;
revoke execute on function v2.log_friendly(uuid, uuid, text, boolean, timestamptz, text, integer, integer, text, uuid)
  from public, anon;
grant execute on function v2.log_friendly(uuid, uuid, text, boolean, timestamptz, text, integer, integer, text, uuid)
  to authenticated;

-- ---------------------------------------------------------------- tournaments

create or replace function v2.set_edition_concluded(p_edition uuid, p_concluded boolean, p_champion uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_edition_staff(p_edition, true) then
    raise exception 'Only organisers can conclude a tournament' using errcode = '42501';
  end if;
  if p_concluded then
    if exists (select 1 from v2.matches where edition_id = p_edition and status = 'live') then
      raise exception 'A match is still live. Finish it before concluding the tournament.' using errcode = 'P0001';
    end if;
    if p_champion is not null
       and not exists (select 1 from v2.entries where edition_id = p_edition and team_id = p_champion) then
      raise exception 'The champion must be one of the teams in this tournament' using errcode = '23514';
    end if;
    update v2.competition_editions
       set concluded_at = now(), champion_team_id = p_champion
     where id = p_edition;
    delete from v2.edition_invite_links where edition_id = p_edition;
  else
    update v2.competition_editions set concluded_at = null, champion_team_id = null where id = p_edition;
  end if;
end;
$$;

-- Entries: a team that has played stays; its unplayed fixtures go with it.
-- Groups are fixed once a team has played in its group.
create or replace function private.guard_entry_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Whole tournament being deleted (cascade): nothing to protect.
  if not exists (select 1 from v2.competition_editions where id = old.edition_id) then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if exists (select 1 from v2.bracket_seeds where edition_id = old.edition_id and team_id = old.team_id) then
      raise exception 'This team is in the knockout draw, so it can''t be removed' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from v2.matches m
       where m.edition_id = old.edition_id and old.team_id in (m.home_team_id, m.away_team_id)
         and (m.status in ('live', 'finished')
              or exists (select 1 from v2.match_events e where e.match_id = m.id and e.voided_at is null))
    ) then
      raise exception 'This team has played here. Removing it would wipe those results from other teams too, so it stays.'
        using errcode = 'P0001';
    end if;
    delete from v2.matches m
     where m.edition_id = old.edition_id and old.team_id in (m.home_team_id, m.away_team_id);
    return old;
  end if;
  if new.group_label is distinct from old.group_label and exists (
    select 1 from v2.matches m
     where m.edition_id = old.edition_id and m.bracket_round is null
       and old.team_id in (m.home_team_id, m.away_team_id)
       and m.status in ('live', 'finished')
  ) then
    raise exception 'This team has played group matches, so it can''t change group' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_entry_change() from public, anon, authenticated;
drop trigger if exists entries_guard on v2.entries;
create trigger entries_guard before update or delete on v2.entries
  for each row execute function private.guard_entry_change();

create or replace function private.guard_edition_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.format is distinct from old.format
     and exists (select 1 from v2.matches where edition_id = new.id) then
    raise exception 'This tournament already has fixtures, so its format can''t change. Delete the fixtures first.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_edition_change() from public, anon, authenticated;
drop trigger if exists competition_editions_guard on v2.competition_editions;
create trigger competition_editions_guard before update of format on v2.competition_editions
  for each row execute function private.guard_edition_change();

-- A win is worth at least a draw, a draw at least a loss (new writes only).
alter table v2.competition_editions drop constraint if exists competition_editions_points_order;
alter table v2.competition_editions add constraint competition_editions_points_order
  check (points_win >= points_draw and points_draw >= points_loss) not valid;
