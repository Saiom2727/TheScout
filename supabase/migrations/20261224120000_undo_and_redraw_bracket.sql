-- =====================================================================
-- Undo and redo for the knockout bracket
-- =====================================================================
-- Until now a drawn bracket could not be taken back: generate_bracket
-- refuses when a bracket exists and bracket_seeds could not be deleted by
-- organisers. These two functions let an organiser
--   * undo the knockout stage (reset_bracket), or
--   * change the seeding and redraw it in one step (redraw_bracket),
-- as long as no knockout match has started, so no result is ever lost.
-- =====================================================================

create or replace function private.clear_bracket(p_edition uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed int;
begin
  if (select concluded_at from v2.competition_editions where id = p_edition) is not null then
    raise exception 'Reopen the tournament first' using errcode = 'P0001';
  end if;
  if exists (select 1 from v2.matches
              where edition_id = p_edition and bracket_round is not null
                and (status <> 'scheduled' or locked_at is not null)) then
    raise exception 'A knockout match has already started, so the knockout stage can''t be undone'
      using errcode = 'P0001';
  end if;
  delete from v2.matches where edition_id = p_edition and bracket_round is not null;
  get diagnostics removed = row_count;
  delete from v2.bracket_seeds where edition_id = p_edition;
  update v2.competition_editions set bracket_size = null where id = p_edition;
  return removed;
end;
$$;
revoke execute on function private.clear_bracket(uuid) from public, anon, authenticated;

-- Organiser: delete the knockout matches and seeding. Returns how many matches went.
create or replace function v2.reset_bracket(p_edition uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_edition_staff(p_edition, true) then
    raise exception 'Only organisers can undo the knockout stage' using errcode = '42501';
  end if;
  return private.clear_bracket(p_edition);
end;
$$;
revoke execute on function v2.reset_bracket(uuid) from public, anon;
grant execute on function v2.reset_bracket(uuid) to authenticated;

-- Organiser: replace the seeding (p_teams in seed order) and redraw the first round.
create or replace function v2.redraw_bracket(p_edition uuid, p_teams uuid[])
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_edition_staff(p_edition, true) then
    raise exception 'Only organisers can change the knockout stage' using errcode = '42501';
  end if;
  perform private.clear_bracket(p_edition);
  return v2.generate_bracket(p_edition, p_teams);
end;
$$;
revoke execute on function v2.redraw_bracket(uuid, uuid[]) from public, anon;
grant execute on function v2.redraw_bracket(uuid, uuid[]) to authenticated;
