-- =====================================================================
-- The Scout V2 · 0007 · Match engine v2 (FINAL_PLAN Phase 1A)
-- =====================================================================
-- Blueprint fixes adopted:
--   I3/F4  score = f(events): the trigger recomputes the score from
--          non-voided goal events; "quick +1" logs an unattributed goal.
--   I4     events are voided, never deleted (undo = void).
--   F9     idempotent taps: client_event_id unique per match.
--   F3     trust separate from status; organiser Lock => verified.
--   F6     a level knockout match needs a shoot-out before full time.
--   I7     clients can no longer write match_events directly (RPC only).
-- =====================================================================

alter type v2.event_type add value if not exists 'second_yellow';
alter type v2.event_type add value if not exists 'motm';

create type v2.trust_level as enum ('pending', 'confirmed', 'verified', 'disputed', 'void');

alter table v2.matches
  add column if not exists trust v2.trust_level not null default 'pending',
  add column if not exists locked_at timestamptz,
  add column if not exists locked_by uuid references v2.profiles (id) on delete set null;

alter table v2.match_events
  add column if not exists client_event_id uuid,
  add column if not exists voided_at timestamptz,
  add column if not exists voided_by uuid references v2.profiles (id) on delete set null,
  -- strictly increasing order of logging (timestamps can tie within a transaction)
  add column if not exists seq bigint generated always as identity;
create unique index if not exists match_events_client_event_uq
  on v2.match_events (match_id, client_event_id) where client_event_id is not null;

create table if not exists audit.match_log (
  id        bigint generated always as identity primary key,
  match_id  uuid not null,
  action    text not null,          -- lock | unlock
  actor_id  uuid,
  at        timestamptz not null default now()
);
revoke all on audit.match_log from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Score is derived from events (single source of truth)
-- ---------------------------------------------------------------------
create or replace function private.recompute_score(p_match uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update v2.matches m set
    home_score = (select count(*) from v2.match_events e
                  where e.match_id = m.id and e.voided_at is null
                    and ((e.type in ('goal', 'penalty_goal') and e.team_id = m.home_team_id)
                      or (e.type = 'own_goal' and e.team_id = m.away_team_id))),
    away_score = (select count(*) from v2.match_events e
                  where e.match_id = m.id and e.voided_at is null
                    and ((e.type in ('goal', 'penalty_goal') and e.team_id = m.away_team_id)
                      or (e.type = 'own_goal' and e.team_id = m.home_team_id)))
  where m.id = p_match;
$$;
revoke execute on function private.recompute_score(uuid) from public, anon, authenticated;

create or replace function private.match_event_effects()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.recompute_score(coalesce(new.match_id, old.match_id));
  insert into audit.match_event_history (match_id, event_id, action, old_row, new_row, actor_id)
  values (
    coalesce(new.match_id, old.match_id), coalesce(new.id, old.id), lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    (select auth.uid())
  );
  return null;
end;
$$;

-- Locked matches are frozen.
create or replace function private.validate_match_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare m v2.matches;
begin
  select * into m from v2.matches where id = new.match_id;
  if m.locked_at is not null then
    raise exception 'This result is locked. Ask the organiser to unlock it.' using errcode = 'P0001';
  end if;
  if new.team_id not in (m.home_team_id, m.away_team_id) then
    raise exception 'That team is not playing in this match' using errcode = '23514';
  end if;
  if new.membership_id is not null and not exists (
    select 1 from v2.team_memberships where id = new.membership_id and team_id = new.team_id and role = 'player'
  ) then
    raise exception 'That player is not on this team''s roster' using errcode = '23514';
  end if;
  if new.assist_membership_id is not null and not exists (
    select 1 from v2.team_memberships where id = new.assist_membership_id and team_id = new.team_id and role = 'player'
  ) then
    raise exception 'The assisting player is not on this team''s roster' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Full time in a knockout needs a winner (F6); trust follows status.
create or replace function private.validate_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare fmt v2.competition_format;
begin
  if new.kind = 'competition' and (
       not exists (select 1 from v2.entries where edition_id = new.edition_id and team_id = new.home_team_id)
    or not exists (select 1 from v2.entries where edition_id = new.edition_id and team_id = new.away_team_id)
  ) then
    raise exception 'Both teams must be entered in this competition' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and old.locked_at is not null and new.locked_at is not null
     and (new.status <> old.status or new.home_pens is distinct from old.home_pens
          or new.away_pens is distinct from old.away_pens) then
    raise exception 'This result is locked. Ask the organiser to unlock it.' using errcode = 'P0001';
  end if;
  if new.status = 'finished' and (tg_op = 'INSERT' or old.status <> 'finished') then
    select format into fmt from v2.competition_editions where id = new.edition_id;
    if fmt = 'knockout' and new.home_score = new.away_score
       and (new.home_pens is null or new.home_pens = new.away_pens) then
      raise exception 'A knockout match can’t end level: add the penalty shoot-out score first' using errcode = '23514';
    end if;
    new.finalized_at := now();
  elsif new.status <> 'finished' then
    new.finalized_at := null;
    if new.locked_at is null then new.trust := 'pending'; end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- RPCs (the only write path for events)
-- ---------------------------------------------------------------------
create or replace function v2.log_event(
  p_match           uuid,
  p_team            uuid,
  p_type            text,
  p_membership      uuid default null,
  p_assist          uuid default null,
  p_minute          int default null,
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

  insert into v2.match_events (match_id, team_id, membership_id, assist_membership_id, type, minute, client_event_id, created_by)
  values (p_match, p_team, p_membership, p_assist, p_type::v2.event_type, p_minute, p_client_event_id, (select auth.uid()))
  on conflict (match_id, client_event_id) where client_event_id is not null do nothing
  returning id into new_id;
  if new_id is null then
    select id into new_id from v2.match_events where match_id = p_match and client_event_id = p_client_event_id;
  end if;
  return new_id;
end;
$$;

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
    update v2.match_events set voided_at = now(), voided_by = (select auth.uid()) where id = p_event;
  end if;
end;
$$;

-- Undo = void the most recent non-voided event of this match.
create or replace function v2.undo_last_event(p_match uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare last_id uuid;
begin
  if not private.can_score_match(p_match) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select id into last_id from v2.match_events
   where match_id = p_match and voided_at is null order by seq desc limit 1;
  if last_id is null then raise exception 'Nothing to undo' using errcode = 'P0001'; end if;
  perform v2.void_event(last_id);
  return last_id;
end;
$$;

-- Quick +/- : +1 logs an unattributed goal; -1 voids the latest unattributed goal.
create or replace function v2.adjust_score(p_match uuid, p_home boolean, p_delta int)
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
  select * into m from v2.matches where id = p_match;
  side := case when p_home then m.home_team_id else m.away_team_id end;
  if p_delta = 1 then
    insert into v2.match_events (match_id, team_id, type, created_by) values (p_match, side, 'goal', (select auth.uid()));
  else
    select id into target from v2.match_events
     where match_id = p_match and team_id = side and type = 'goal' and membership_id is null and voided_at is null
     order by seq desc limit 1;
    if target is null then
      raise exception 'No unattributed goal to remove: undo the specific goal in the timeline' using errcode = 'P0001';
    end if;
    perform v2.void_event(target);
  end if;
  select * into result from v2.matches where id = p_match;
  return result;
end;
$$;

-- Organiser locks a finished competition result => Verified (F3).
create or replace function v2.lock_match(p_match uuid, p_lock boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare m v2.matches;
begin
  select * into m from v2.matches where id = p_match;
  if not found or m.edition_id is null or not private.is_edition_staff(m.edition_id, true) then
    raise exception 'Only organisers can lock results' using errcode = '42501';
  end if;
  if p_lock then
    if m.status <> 'finished' then raise exception 'Set full time before locking' using errcode = 'P0001'; end if;
    update v2.matches set locked_at = now(), locked_by = (select auth.uid()), trust = 'verified' where id = p_match;
  else
    update v2.matches set locked_at = null, locked_by = null, trust = 'pending' where id = p_match;
  end if;
  insert into audit.match_log (match_id, action, actor_id)
  values (p_match, case when p_lock then 'lock' else 'unlock' end, (select auth.uid()));
end;
$$;

revoke execute on function v2.log_event(uuid, uuid, text, uuid, uuid, int, uuid) from public, anon;
revoke execute on function v2.void_event(uuid) from public, anon;
revoke execute on function v2.undo_last_event(uuid) from public, anon;
revoke execute on function v2.lock_match(uuid, boolean) from public, anon;
grant execute on function v2.log_event(uuid, uuid, text, uuid, uuid, int, uuid) to authenticated;
grant execute on function v2.void_event(uuid) to authenticated;
grant execute on function v2.undo_last_event(uuid) to authenticated;
grant execute on function v2.lock_match(uuid, boolean) to authenticated;

-- Events: RPC-only from now on (I7); trust/lock columns are RPC-only too.
revoke insert, update, delete on v2.match_events from authenticated;
drop policy if exists "match_events: scorers insert" on v2.match_events;
drop policy if exists "match_events: scorers update" on v2.match_events;
drop policy if exists "match_events: scorers delete" on v2.match_events;

-- Backfill: goals added with the old manual +/- have no event. Record the
-- difference as unattributed goal events so recomputing loses nothing.
do $$
declare
  r record;
  ev_home int;
  ev_away int;
begin
  for r in select * from v2.matches loop
    select count(*) filter (where (type in ('goal','penalty_goal') and team_id = r.home_team_id)
                              or (type = 'own_goal' and team_id = r.away_team_id)),
           count(*) filter (where (type in ('goal','penalty_goal') and team_id = r.away_team_id)
                              or (type = 'own_goal' and team_id = r.home_team_id))
      into ev_home, ev_away
      from v2.match_events where match_id = r.id and voided_at is null;
    if r.home_score > ev_home then
      insert into v2.match_events (match_id, team_id, type)
      select r.id, r.home_team_id, 'goal' from generate_series(1, r.home_score - ev_home);
    end if;
    if r.away_score > ev_away then
      insert into v2.match_events (match_id, team_id, type)
      select r.id, r.away_team_id, 'goal' from generate_series(1, r.away_score - ev_away);
    end if;
    perform private.recompute_score(r.id);
  end loop;
end $$;
