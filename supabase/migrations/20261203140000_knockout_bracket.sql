-- =====================================================================
-- The Scout V2 · 0008 · Knockout bracket with auto-advance (Phase 1A)
-- =====================================================================
-- Matches are created only when both teams are known (no "TBD" rows):
--   round 1: slot k = seed k+1 vs seed N-k (N = bracket size, a power of
--            two). Seeds above the team count are byes: the other team
--            goes straight through. Byes are therefore spread out and two
--            byes never meet.
--   round r+1, slot k = winner(r, 2k) vs winner(r, 2k+1).
-- advance_bracket() fills every match it can; it runs after generation
-- and whenever a bracket match reaches full time.
-- Limitation: changing a result after the next round exists does not
-- re-seat the winner (organiser deletes and regenerates that match).
-- =====================================================================

alter table v2.competition_editions add column if not exists bracket_size int
  check (bracket_size is null or bracket_size in (2, 4, 8, 16, 32, 64));

create table if not exists v2.bracket_seeds (
  edition_id uuid not null references v2.competition_editions (id) on delete cascade,
  team_id    uuid not null references v2.teams (id) on delete restrict,
  seed       int not null check (seed >= 1),
  primary key (edition_id, team_id),
  unique (edition_id, seed)
);
alter table v2.bracket_seeds enable row level security;
revoke insert, update, delete on v2.bracket_seeds from authenticated;
create policy "bracket_seeds: public read" on v2.bracket_seeds for select using (true);

alter table v2.matches
  add column if not exists bracket_round int check (bracket_round >= 1),
  add column if not exists bracket_slot int check (bracket_slot >= 0);
create unique index if not exists matches_bracket_slot_uq
  on v2.matches (edition_id, bracket_round, bracket_slot) where bracket_round is not null;

create or replace function private.bracket_round_label(p_round int, p_size int)
returns text
language sql
immutable
set search_path = ''
as $$
  select case (p_size / (2 ^ (p_round - 1))::int)
    when 2 then 'Final' when 4 then 'Semi-final' when 8 then 'Quarter-final'
    else 'Round of ' || (p_size / (2 ^ (p_round - 1))::int)::text end;
$$;
revoke execute on function private.bracket_round_label(int, int) from public, anon, authenticated;

-- Winner of a bracket slot, or null if not decided yet.
create or replace function private.bracket_winner(p_edition uuid, p_round int, p_slot int)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  n int;
  size int;
  a uuid;
  b uuid;
  m v2.matches;
begin
  select bracket_size into size from v2.competition_editions where id = p_edition;
  if p_round = 1 then
    select count(*) into n from v2.bracket_seeds where edition_id = p_edition;
    select team_id into a from v2.bracket_seeds where edition_id = p_edition and seed = p_slot + 1;
    select team_id into b from v2.bracket_seeds where edition_id = p_edition and seed = size - p_slot;
    if a is null or b is null then return coalesce(a, b); end if;  -- bye
  end if;
  select * into m from v2.matches
   where edition_id = p_edition and bracket_round = p_round and bracket_slot = p_slot;
  if not found or m.status <> 'finished' then return null; end if;
  if m.home_score <> m.away_score then
    return case when m.home_score > m.away_score then m.home_team_id else m.away_team_id end;
  end if;
  if m.home_pens is not null and m.home_pens <> m.away_pens then
    return case when m.home_pens > m.away_pens then m.home_team_id else m.away_team_id end;
  end if;
  return null;
end;
$$;
revoke execute on function private.bracket_winner(uuid, int, int) from public, anon, authenticated;

create or replace function private.advance_bracket(p_edition uuid)
returns int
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
revoke execute on function private.advance_bracket(uuid) from public, anon, authenticated;

-- Organiser: draw the bracket from an ordered list of entered teams.
create or replace function v2.generate_bracket(p_edition uuid, p_teams uuid[])
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int := coalesce(array_length(p_teams, 1), 0);
  size int := 2;
  i int;
begin
  if not private.is_edition_staff(p_edition, true) then
    raise exception 'Only organisers can draw the bracket' using errcode = '42501';
  end if;
  if (select format from v2.competition_editions where id = p_edition) <> 'knockout' then
    raise exception 'Brackets are for knockout competitions' using errcode = 'P0001';
  end if;
  if exists (select 1 from v2.matches where edition_id = p_edition) then
    raise exception 'This competition already has fixtures. Delete them first.' using errcode = 'P0001';
  end if;
  if n < 2 or n > 64 then raise exception 'A bracket needs 2–64 teams' using errcode = '22023'; end if;
  if exists (select 1 from unnest(p_teams) t
             where not exists (select 1 from v2.entries e where e.edition_id = p_edition and e.team_id = t)) then
    raise exception 'Every team must be entered in this competition' using errcode = '23514';
  end if;
  while size < n loop size := size * 2; end loop;

  delete from v2.bracket_seeds where edition_id = p_edition;
  for i in 1 .. n loop
    insert into v2.bracket_seeds (edition_id, team_id, seed) values (p_edition, p_teams[i], i);
  end loop;
  update v2.competition_editions set bracket_size = size where id = p_edition;
  return private.advance_bracket(p_edition);
end;
$$;
revoke execute on function v2.generate_bracket(uuid, uuid[]) from public, anon;
grant execute on function v2.generate_bracket(uuid, uuid[]) to authenticated;

-- Full time (or a corrected shoot-out) in a bracket match advances the winner.
create or replace function private.bracket_after_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.bracket_round is not null and new.status = 'finished' then
    perform private.advance_bracket(new.edition_id);
  end if;
  return null;
end;
$$;
revoke execute on function private.bracket_after_match() from public, anon, authenticated;
drop trigger if exists matches_bracket_advance on v2.matches;
create trigger matches_bracket_advance after update of status, home_pens, away_pens on v2.matches
  for each row execute function private.bracket_after_match();
