-- =====================================================================
-- THE SCOUT · Teams, rosters, tournaments, matches, match events
-- =====================================================================
-- Run this once in Supabase → SQL Editor (safe to re-run).
--
-- Model overview
--   teams              a club / side. Managed by its creator (created_by).
--   team_members       roster entries. role = player | coach | staff.
--                      profile_id is OPTIONAL: hosts can register players
--                      who don't have an account yet; players claim later.
--                      One person can hold several rows (e.g. player AND
--                      coach of the same team, or play for two teams).
--   tournaments        hosted by a profile (host_id).
--   tournament_teams   which teams are entered (+ optional group name).
--   matches            fixture + result. Score is stored on the match.
--   match_events       goals / cards. Goal events auto-update the score.
--
-- Does NOT touch the existing clubs / competitions / seasons /
-- player_claims / verification_records tables.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.teams (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          text not null check (char_length(name) between 2 and 60),
  short_name    text check (char_length(short_name) between 1 and 4),
  sport         text not null default 'Football',
  city          text,
  bio           text,
  logo_url      text,
  primary_color text not null default '#111111' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  founded_year  int check (founded_year between 1800 and 2100),
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);

create table if not exists public.team_members (
  id               uuid primary key default gen_random_uuid(),
  team_id          uuid not null references public.teams(id) on delete cascade,
  profile_id       uuid references public.profiles(id) on delete set null,
  claim_profile_id uuid references public.profiles(id) on delete set null,
  display_name     text not null check (char_length(display_name) between 1 and 60),
  role             text not null default 'player' check (role in ('player', 'coach', 'staff')),
  staff_title      text,
  jersey_number    int check (jersey_number between 0 and 99),
  position         text,
  is_captain       boolean not null default false,
  active           boolean not null default true,
  created_at       timestamptz not null default now()
);
create index if not exists team_members_team_idx on public.team_members (team_id);
create index if not exists team_members_profile_idx on public.team_members (profile_id);
create unique index if not exists team_members_unique_person_role
  on public.team_members (team_id, profile_id, role) where profile_id is not null;

create table if not exists public.tournaments (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          text not null check (char_length(name) between 3 and 80),
  sport         text not null default 'Football',
  format        text not null default 'league' check (format in ('league', 'knockout', 'groups')),
  description   text,
  location      text,
  start_date    date,
  end_date      date,
  logo_url      text,
  primary_color text not null default '#111111' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  points_win    int not null default 3,
  points_draw   int not null default 1,
  points_loss   int not null default 0,
  host_id       uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index if not exists tournaments_host_idx on public.tournaments (host_id);
create index if not exists tournaments_start_idx on public.tournaments (start_date desc);

create table if not exists public.tournament_teams (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  team_id       uuid not null references public.teams(id) on delete cascade,
  group_name    text,
  created_at    timestamptz not null default now(),
  primary key (tournament_id, team_id)
);
create index if not exists tournament_teams_team_idx on public.tournament_teams (team_id);

create table if not exists public.matches (
  id             uuid primary key default gen_random_uuid(),
  tournament_id  uuid references public.tournaments(id) on delete cascade,
  home_team_id   uuid not null references public.teams(id) on delete restrict,
  away_team_id   uuid not null references public.teams(id) on delete restrict,
  round          text,
  kickoff_at     timestamptz,
  venue          text,
  status         text not null default 'scheduled'
                 check (status in ('scheduled', 'live', 'finished', 'postponed', 'cancelled')),
  home_score     int not null default 0 check (home_score >= 0),
  away_score     int not null default 0 check (away_score >= 0),
  home_penalties int check (home_penalties >= 0),
  away_penalties int check (away_penalties >= 0),
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  check (home_team_id <> away_team_id)
);
create index if not exists matches_tournament_idx on public.matches (tournament_id, kickoff_at);
create index if not exists matches_home_idx on public.matches (home_team_id);
create index if not exists matches_away_idx on public.matches (away_team_id);
create index if not exists matches_status_idx on public.matches (status);

create table if not exists public.match_events (
  id               uuid primary key default gen_random_uuid(),
  match_id         uuid not null references public.matches(id) on delete cascade,
  team_id          uuid not null references public.teams(id) on delete cascade,
  member_id        uuid references public.team_members(id) on delete set null,
  assist_member_id uuid references public.team_members(id) on delete set null,
  type             text not null check (type in
                   ('goal', 'penalty_goal', 'own_goal', 'penalty_miss', 'yellow_card', 'red_card')),
  minute           int check (minute between 0 and 150),
  created_at       timestamptz not null default now()
);
create index if not exists match_events_match_idx on public.match_events (match_id);
create index if not exists match_events_member_idx on public.match_events (member_id);
create index if not exists match_events_assist_idx on public.match_events (assist_member_id);

-- ---------------------------------------------------------------------
-- Permission helpers (security definer so policies don't recurse)
-- ---------------------------------------------------------------------
create or replace function public.is_tournament_host(t_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from tournaments where id = t_id and host_id = auth.uid());
$$;

create or replace function public.can_manage_team(t_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from teams where id = t_id and created_by = auth.uid());
$$;

create or replace function public.can_manage_match(m_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from matches m
    left join tournaments t on t.id = m.tournament_id
    where m.id = m_id
      and ((m.tournament_id is not null and t.host_id = auth.uid())
        or (m.tournament_id is null and m.created_by = auth.uid()))
  );
$$;

-- ---------------------------------------------------------------------
-- Match event validation + automatic score keeping
-- ---------------------------------------------------------------------
create or replace function public.validate_match_event()
returns trigger language plpgsql set search_path = public as $$
declare m matches;
begin
  select * into m from matches where id = new.match_id;
  if new.team_id not in (m.home_team_id, m.away_team_id) then
    raise exception 'That team is not playing in this match';
  end if;
  if new.member_id is not null and not exists
     (select 1 from team_members where id = new.member_id and team_id = new.team_id) then
    raise exception 'That player is not on this team''s roster';
  end if;
  if new.assist_member_id is not null and not exists
     (select 1 from team_members where id = new.assist_member_id and team_id = new.team_id) then
    raise exception 'The assisting player is not on this team''s roster';
  end if;
  return new;
end $$;

drop trigger if exists match_events_validate on public.match_events;
create trigger match_events_validate before insert or update on public.match_events
  for each row execute function public.validate_match_event();

create or replace function public.apply_goal_event()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ev    match_events;
  delta int;
  m     matches;
  scorer_team uuid;
begin
  if tg_op = 'INSERT' then ev := new; delta := 1; else ev := old; delta := -1; end if;
  if ev.type not in ('goal', 'penalty_goal', 'own_goal') then return null; end if;

  select * into m from matches where id = ev.match_id;
  if not found then return null; end if; -- match itself is being deleted

  scorer_team := case
    when ev.type = 'own_goal' and ev.team_id = m.home_team_id then m.away_team_id
    when ev.type = 'own_goal' then m.home_team_id
    else ev.team_id end;

  update matches set
    home_score = greatest(0, home_score + case when scorer_team = m.home_team_id then delta else 0 end),
    away_score = greatest(0, away_score + case when scorer_team = m.away_team_id then delta else 0 end)
  where id = m.id;
  return null;
end $$;

drop trigger if exists match_events_score on public.match_events;
create trigger match_events_score after insert or delete on public.match_events
  for each row execute function public.apply_goal_event();

-- ---------------------------------------------------------------------
-- Roster claims: a signed-in user says "that's me" on an unlinked
-- roster entry; the team manager approves or rejects.
-- ---------------------------------------------------------------------
create or replace function public.request_roster_claim(member uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update team_members set claim_profile_id = auth.uid()
  where id = member and profile_id is null and claim_profile_id is null;
  if not found then raise exception 'This spot is already linked or has a pending claim'; end if;
end $$;

create or replace function public.resolve_roster_claim(member uuid, approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare tm team_members;
begin
  select * into tm from team_members where id = member;
  if not found or not can_manage_team(tm.team_id) then raise exception 'Not allowed'; end if;
  update team_members set
    profile_id = case when approve then claim_profile_id else profile_id end,
    claim_profile_id = null
  where id = member;
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security: everything is publicly readable (results are
-- meant to be shared); writes only by the owner / host.
-- ---------------------------------------------------------------------
alter table public.teams            enable row level security;
alter table public.team_members     enable row level security;
alter table public.tournaments      enable row level security;
alter table public.tournament_teams enable row level security;
alter table public.matches          enable row level security;
alter table public.match_events     enable row level security;

-- teams
drop policy if exists "teams: public read"   on public.teams;
drop policy if exists "teams: owner insert"  on public.teams;
drop policy if exists "teams: owner update"  on public.teams;
drop policy if exists "teams: owner delete"  on public.teams;
create policy "teams: public read"  on public.teams for select using (true);
create policy "teams: owner insert" on public.teams for insert to authenticated with check (created_by = auth.uid());
create policy "teams: owner update" on public.teams for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy "teams: owner delete" on public.teams for delete to authenticated using (created_by = auth.uid());

-- team_members
drop policy if exists "team_members: public read"     on public.team_members;
drop policy if exists "team_members: manager insert"  on public.team_members;
drop policy if exists "team_members: manager update"  on public.team_members;
drop policy if exists "team_members: manager delete"  on public.team_members;
create policy "team_members: public read"    on public.team_members for select using (true);
create policy "team_members: manager insert" on public.team_members for insert to authenticated with check (public.can_manage_team(team_id));
create policy "team_members: manager update" on public.team_members for update to authenticated using (public.can_manage_team(team_id)) with check (public.can_manage_team(team_id));
create policy "team_members: manager delete" on public.team_members for delete to authenticated using (public.can_manage_team(team_id));

-- tournaments
drop policy if exists "tournaments: public read" on public.tournaments;
drop policy if exists "tournaments: host insert" on public.tournaments;
drop policy if exists "tournaments: host update" on public.tournaments;
drop policy if exists "tournaments: host delete" on public.tournaments;
create policy "tournaments: public read" on public.tournaments for select using (true);
create policy "tournaments: host insert" on public.tournaments for insert to authenticated with check (host_id = auth.uid());
create policy "tournaments: host update" on public.tournaments for update to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy "tournaments: host delete" on public.tournaments for delete to authenticated using (host_id = auth.uid());

-- tournament_teams
drop policy if exists "tournament_teams: public read" on public.tournament_teams;
drop policy if exists "tournament_teams: host insert" on public.tournament_teams;
drop policy if exists "tournament_teams: host update" on public.tournament_teams;
drop policy if exists "tournament_teams: host delete" on public.tournament_teams;
create policy "tournament_teams: public read" on public.tournament_teams for select using (true);
create policy "tournament_teams: host insert" on public.tournament_teams for insert to authenticated with check (public.is_tournament_host(tournament_id));
create policy "tournament_teams: host update" on public.tournament_teams for update to authenticated using (public.is_tournament_host(tournament_id));
create policy "tournament_teams: host delete" on public.tournament_teams for delete to authenticated using (public.is_tournament_host(tournament_id));

-- matches
drop policy if exists "matches: public read"     on public.matches;
drop policy if exists "matches: manager insert"  on public.matches;
drop policy if exists "matches: manager update"  on public.matches;
drop policy if exists "matches: manager delete"  on public.matches;
create policy "matches: public read" on public.matches for select using (true);
create policy "matches: manager insert" on public.matches for insert to authenticated with check (
  created_by = auth.uid() and (tournament_id is null or public.is_tournament_host(tournament_id))
);
create policy "matches: manager update" on public.matches for update to authenticated using (public.can_manage_match(id));
create policy "matches: manager delete" on public.matches for delete to authenticated using (public.can_manage_match(id));

-- match_events
drop policy if exists "match_events: public read"    on public.match_events;
drop policy if exists "match_events: manager insert" on public.match_events;
drop policy if exists "match_events: manager delete" on public.match_events;
create policy "match_events: public read"    on public.match_events for select using (true);
create policy "match_events: manager insert" on public.match_events for insert to authenticated with check (public.can_manage_match(match_id));
create policy "match_events: manager delete" on public.match_events for delete to authenticated using (public.can_manage_match(match_id));

-- Explicit grants (in case automatic API exposure is off for new tables)
grant select on public.teams, public.team_members, public.tournaments,
                public.tournament_teams, public.matches, public.match_events to anon, authenticated;
grant insert, update, delete on public.teams, public.team_members, public.tournaments,
                public.tournament_teams, public.matches, public.match_events to authenticated;
grant execute on function public.request_roster_claim(uuid), public.resolve_roster_claim(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Storage: public bucket for team / tournament logos.
-- Files go under "<user id>/..." and only that user can write there.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "logos: public read"  on storage.objects;
drop policy if exists "logos: own upload"   on storage.objects;
drop policy if exists "logos: own update"   on storage.objects;
drop policy if exists "logos: own delete"   on storage.objects;
create policy "logos: public read" on storage.objects for select using (bucket_id = 'logos');
create policy "logos: own upload"  on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "logos: own update"  on storage.objects for update to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "logos: own delete"  on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- Realtime: live score updates on the match page
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and tablename = 'matches') then
    alter publication supabase_realtime add table public.matches;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and tablename = 'match_events') then
    alter publication supabase_realtime add table public.match_events;
  end if;
end $$;

-- Make PostgREST pick up the new tables immediately
notify pgrst, 'reload schema';
