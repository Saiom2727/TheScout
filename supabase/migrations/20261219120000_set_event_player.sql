-- =====================================================================
-- The Scout V2 · 0016 · Name the player on an "unknown player" event
-- =====================================================================
-- v2.set_event_player(event, player, assist): a scorekeeper taps an
-- "Unknown player" row in the match timeline and picks who it was.
--
-- Same mechanism as log_event filling an unknown goal after full time:
-- one statement inserts the named copy (replaces_event = the unknown one,
-- same team / type / minute / created_at, so it keeps its place in the
-- timeline) and voids the unknown one. The score never changes, all the
-- usual event checks run on the new row, and v2.void_event on the named
-- copy brings the unknown event back.
-- =====================================================================

create or replace function v2.set_event_player(
  p_event uuid,
  p_membership uuid,
  p_assist uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  ev v2.match_events;
  new_id uuid;
begin
  select * into ev from v2.match_events where id = p_event;
  if not found or not private.can_score_match(ev.match_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if ev.voided_at is not null then
    raise exception 'That event was removed. Refresh the page.' using errcode = 'P0001';
  end if;
  if ev.membership_id is not null then
    raise exception 'This event already has a player. Remove it and log it again to change it.'
      using errcode = 'P0001';
  end if;
  if p_membership is null then
    raise exception 'Choose a player' using errcode = '22023';
  end if;
  if p_assist is not null and (ev.type <> 'goal' or p_assist = p_membership) then
    raise exception 'Assists only go with a goal, by a different player' using errcode = '22023';
  end if;

  with ins as (
    insert into v2.match_events (match_id, team_id, membership_id, assist_membership_id, type, minute,
                                 created_by, replaces_event, created_at)
    values (ev.match_id, ev.team_id, p_membership,
            case when ev.type = 'goal' then coalesce(p_assist, ev.assist_membership_id) end,
            ev.type, ev.minute, (select auth.uid()), ev.id, ev.created_at)
    returning id
  ), gone as (
    update v2.match_events set voided_at = now(), voided_by = (select auth.uid())
     where id = ev.id and exists (select 1 from ins)
    returning id
  )
  select ins.id into new_id from ins;
  return new_id;
end;
$$;

revoke execute on function v2.set_event_player(uuid, uuid, uuid) from public, anon;
grant execute on function v2.set_event_player(uuid, uuid, uuid) to authenticated;
