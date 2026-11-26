'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { slugify } from '@/lib/sports/format'
import { roundRobin } from '@/lib/sports/standings'
import type { MatchEventType, MatchStatus } from '@/lib/sports/types'

type State = { error?: string; ok?: string } | undefined

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
async function requireUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return { supabase, user }
}

function str(fd: FormData, key: string, max = 200) {
  const v = fd.get(key)
  if (typeof v !== 'string') return null
  const t = v.trim().slice(0, max)
  return t.length ? t : null
}

function int(fd: FormData, key: string) {
  const v = str(fd, key)
  if (v == null) return null
  const n = Number.parseInt(v, 10)
  return Number.isFinite(n) ? n : null
}

function color(fd: FormData, key = 'primary_color') {
  const v = str(fd, key)
  return v && /^#[0-9a-f]{6}$/i.test(v) ? v : '#0c0d10'
}

function logoUrl(fd: FormData, key = 'logo_url') {
  const v = str(fd, key, 500)
  // only accept images from our own Supabase storage
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  return v && base && v.startsWith(`${base}/storage/v1/object/public/logos/`) ? v : null
}

/** "2026-11-26T18:30" (viewer local time) + browser offset → ISO UTC */
function localDateTime(fd: FormData, key: string) {
  const v = str(fd, key)
  if (!v) return null
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (!m) return null
  const offset = int(fd, 'tz_offset') ?? 0 // minutes, as from Date#getTimezoneOffset
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + offset * 60_000
  return new Date(utc).toISOString()
}

function friendly(error: { message: string; code?: string }) {
  if (error.code === '42501' || /row-level security/i.test(error.message)) return "You don't have permission to do that."
  if (error.code === '23505') return 'That already exists.'
  if (error.code === 'PGRST205' || /schema cache/i.test(error.message))
    return 'Database tables are missing — run the SQL migration in supabase/migrations first.'
  return error.message
}

function refresh() {
  revalidatePath('/', 'layout')
}

// ---------------------------------------------------------------------------
// Tournaments
// ---------------------------------------------------------------------------
export async function createTournament(_: State, fd: FormData): Promise<State> {
  const { supabase, user } = await requireUser()
  if (!user) return { error: 'Sign in to host a tournament.' }

  const name = str(fd, 'name', 80)
  if (!name || name.length < 3) return { error: 'Give your tournament a name (3+ characters).' }
  const format = str(fd, 'format')
  const slug = slugify(name)

  const { error } = await supabase.from('tournaments').insert({
    slug,
    name,
    format: format === 'knockout' || format === 'groups' ? format : 'league',
    sport: str(fd, 'sport', 40) ?? 'Football',
    description: str(fd, 'description', 2000),
    location: str(fd, 'location', 120),
    start_date: str(fd, 'start_date'),
    end_date: str(fd, 'end_date'),
    logo_url: logoUrl(fd),
    primary_color: color(fd),
    host_id: user.id,
  })
  if (error) return { error: friendly(error) }
  refresh()
  redirect(`/tournaments/${slug}/manage`)
}

export async function updateTournament(_: State, fd: FormData): Promise<State> {
  const { supabase, user } = await requireUser()
  if (!user) return { error: 'Sign in first.' }
  const id = str(fd, 'id')
  const name = str(fd, 'name', 80)
  if (!id || !name) return { error: 'Name is required.' }

  const { error } = await supabase
    .from('tournaments')
    .update({
      name,
      description: str(fd, 'description', 2000),
      location: str(fd, 'location', 120),
      start_date: str(fd, 'start_date'),
      end_date: str(fd, 'end_date'),
      logo_url: logoUrl(fd),
      primary_color: color(fd),
      points_win: int(fd, 'points_win') ?? 3,
      points_draw: int(fd, 'points_draw') ?? 1,
      points_loss: int(fd, 'points_loss') ?? 0,
    })
    .eq('id', id)
  if (error) return { error: friendly(error) }
  refresh()
  return { ok: 'Tournament updated.' }
}

export async function deleteTournament(id: string) {
  const { supabase, user } = await requireUser()
  if (!user) return
  await supabase.from('tournaments').delete().eq('id', id)
  refresh()
  redirect('/tournaments')
}

/** Add an existing team, or create a new one on the spot, to a tournament. */
export async function addTeamToTournament(_: State, fd: FormData): Promise<State> {
  const { supabase, user } = await requireUser()
  if (!user) return { error: 'Sign in first.' }
  const tournamentId = str(fd, 'tournament_id')
  if (!tournamentId) return { error: 'Missing tournament.' }

  let teamId = str(fd, 'team_id')
  if (!teamId) {
    const name = str(fd, 'name', 60)
    if (!name || name.length < 2) return { error: 'Pick a team or enter a new team name.' }
    const { data: team, error } = await supabase
      .from('teams')
      .insert({
        slug: slugify(name),
        name,
        short_name: str(fd, 'short_name', 4)?.toUpperCase() ?? null,
        city: str(fd, 'city', 80),
        logo_url: logoUrl(fd),
        primary_color: color(fd),
        created_by: user.id,
      })
      .select('id')
      .single()
    if (error) return { error: friendly(error) }
    teamId = team.id
  }

  const { error } = await supabase
    .from('tournament_teams')
    .insert({ tournament_id: tournamentId, team_id: teamId, group_name: str(fd, 'group_name', 20) })
  if (error) return { error: error.code === '23505' ? 'That team is already in this tournament.' : friendly(error) }
  refresh()
  return { ok: 'Team added.' }
}

export async function removeTeamFromTournament(tournamentId: string, teamId: string) {
  const { supabase } = await requireUser()
  await supabase.from('tournament_teams').delete().eq('tournament_id', tournamentId).eq('team_id', teamId)
  refresh()
}

export async function createMatch(_: State, fd: FormData): Promise<State> {
  const { supabase, user } = await requireUser()
  if (!user) return { error: 'Sign in first.' }
  const home = str(fd, 'home_team_id')
  const away = str(fd, 'away_team_id')
  if (!home || !away) return { error: 'Pick both teams.' }
  if (home === away) return { error: 'A team can’t play itself.' }

  const { error } = await supabase.from('matches').insert({
    tournament_id: str(fd, 'tournament_id'),
    home_team_id: home,
    away_team_id: away,
    round: str(fd, 'round', 40),
    venue: str(fd, 'venue', 120),
    kickoff_at: localDateTime(fd, 'kickoff_at'),
    created_by: user.id,
  })
  if (error) return { error: friendly(error) }
  refresh()
  return { ok: 'Fixture added.' }
}

/** Round-robin fixtures for every team (per group when groups are set). */
export async function generateFixtures(_: State, fd: FormData): Promise<State> {
  const { supabase, user } = await requireUser()
  if (!user) return { error: 'Sign in first.' }
  const tournamentId = str(fd, 'tournament_id')
  if (!tournamentId) return { error: 'Missing tournament.' }

  const { count } = await supabase
    .from('matches')
    .select('id', { count: 'exact', head: true })
    .eq('tournament_id', tournamentId)
  if (count) return { error: 'This tournament already has fixtures. Delete them first to regenerate.' }

  const { data: entries } = await supabase
    .from('tournament_teams')
    .select('team_id, group_name')
    .eq('tournament_id', tournamentId)
  if (!entries || entries.length < 2) return { error: 'Add at least 2 teams first.' }

  const groups = new Map<string, string[]>()
  for (const e of entries) {
    const g = e.group_name ?? ''
    if (!groups.has(g)) groups.set(g, [])
    groups.get(g)!.push(e.team_id)
  }

  const first = localDateTime(fd, 'first_kickoff')
  const gapDays = Math.max(0, int(fd, 'days_between') ?? 7)
  const doubleRound = fd.get('double_round') === 'on'

  const rows: Record<string, unknown>[] = []
  for (const [group, teamIds] of groups) {
    const rounds = roundRobin(teamIds, doubleRound)
    rounds.forEach((pairs, r) => {
      const kickoff = first ? new Date(new Date(first).getTime() + r * gapDays * 86_400_000).toISOString() : null
      for (const [home, away] of pairs) {
        rows.push({
          tournament_id: tournamentId,
          home_team_id: home,
          away_team_id: away,
          round: group ? `Group ${group} · MD ${r + 1}` : `Matchday ${r + 1}`,
          kickoff_at: kickoff,
          created_by: user.id,
        })
      }
    })
  }
  if (!rows.length) return { error: 'Each group needs at least 2 teams.' }

  const { error } = await supabase.from('matches').insert(rows)
  if (error) return { error: friendly(error) }
  refresh()
  return { ok: `Created ${rows.length} fixtures.` }
}

// ---------------------------------------------------------------------------
// Teams & rosters
// ---------------------------------------------------------------------------
export async function createTeam(_: State, fd: FormData): Promise<State> {
  const { supabase, user } = await requireUser()
  if (!user) return { error: 'Sign in to create a team.' }
  const name = str(fd, 'name', 60)
  if (!name || name.length < 2) return { error: 'Team name needs 2+ characters.' }
  const slug = slugify(name)

  const { error } = await supabase.from('teams').insert({
    slug,
    name,
    short_name: str(fd, 'short_name', 4)?.toUpperCase() ?? null,
    city: str(fd, 'city', 80),
    bio: str(fd, 'bio', 1000),
    sport: str(fd, 'sport', 40) ?? 'Football',
    founded_year: int(fd, 'founded_year'),
    logo_url: logoUrl(fd),
    primary_color: color(fd),
    created_by: user.id,
  })
  if (error) return { error: friendly(error) }
  refresh()
  redirect(`/teams/${slug}/manage`)
}

export async function updateTeam(_: State, fd: FormData): Promise<State> {
  const { supabase, user } = await requireUser()
  if (!user) return { error: 'Sign in first.' }
  const id = str(fd, 'id')
  const name = str(fd, 'name', 60)
  if (!id || !name) return { error: 'Team name is required.' }

  const { error } = await supabase
    .from('teams')
    .update({
      name,
      short_name: str(fd, 'short_name', 4)?.toUpperCase() ?? null,
      city: str(fd, 'city', 80),
      bio: str(fd, 'bio', 1000),
      founded_year: int(fd, 'founded_year'),
      logo_url: logoUrl(fd),
      primary_color: color(fd),
    })
    .eq('id', id)
  if (error) return { error: friendly(error) }
  refresh()
  return { ok: 'Team updated.' }
}

export async function addMember(_: State, fd: FormData): Promise<State> {
  const { supabase, user } = await requireUser()
  if (!user) return { error: 'Sign in first.' }
  const teamId = str(fd, 'team_id')
  const name = str(fd, 'display_name', 60)
  if (!teamId || !name) return { error: 'Enter a name.' }
  const role = str(fd, 'role')

  const { error } = await supabase.from('team_members').insert({
    team_id: teamId,
    display_name: name,
    role: role === 'coach' || role === 'staff' ? role : 'player',
    staff_title: str(fd, 'staff_title', 40),
    jersey_number: int(fd, 'jersey_number'),
    position: str(fd, 'position', 20),
    is_captain: fd.get('is_captain') === 'on',
  })
  if (error) return { error: friendly(error) }
  refresh()
  return { ok: `${name} added.` }
}

export async function removeMember(memberId: string) {
  const { supabase } = await requireUser()
  // soft-delete keeps historical goals attached to the name
  await supabase.from('team_members').update({ active: false }).eq('id', memberId)
  refresh()
}

export async function requestClaim(memberId: string) {
  const { supabase, user } = await requireUser()
  if (!user) redirect('/login')
  await supabase.rpc('request_roster_claim', { member: memberId })
  refresh()
}

export async function resolveClaim(memberId: string, approve: boolean) {
  const { supabase } = await requireUser()
  await supabase.rpc('resolve_roster_claim', { member: memberId, approve })
  refresh()
}

// ---------------------------------------------------------------------------
// Matches & live scoring
// ---------------------------------------------------------------------------
const STATUSES: MatchStatus[] = ['scheduled', 'live', 'finished', 'postponed', 'cancelled']
const EVENT_TYPES: MatchEventType[] = ['goal', 'penalty_goal', 'own_goal', 'penalty_miss', 'yellow_card', 'red_card']

export async function setMatchStatus(matchId: string, status: MatchStatus) {
  if (!STATUSES.includes(status)) return
  const { supabase } = await requireUser()
  await supabase.from('matches').update({ status }).eq('id', matchId)
  refresh()
}

/** Manual +/- for goals where the scorer isn't known. */
export async function adjustScore(matchId: string, side: 'home' | 'away', delta: 1 | -1) {
  const { supabase } = await requireUser()
  const col = side === 'home' ? 'home_score' : 'away_score'
  const { data } = await supabase.from('matches').select(col).eq('id', matchId).single()
  if (!data) return
  const current = (data as Record<string, number>)[col]
  await supabase.from('matches').update({ [col]: Math.max(0, current + delta) }).eq('id', matchId)
  refresh()
}

export async function updateMatchDetails(_: State, fd: FormData): Promise<State> {
  const { supabase, user } = await requireUser()
  if (!user) return { error: 'Sign in first.' }
  const id = str(fd, 'id')
  if (!id) return { error: 'Missing match.' }
  const hp = int(fd, 'home_penalties')
  const ap = int(fd, 'away_penalties')

  const { error } = await supabase
    .from('matches')
    .update({
      round: str(fd, 'round', 40),
      venue: str(fd, 'venue', 120),
      kickoff_at: localDateTime(fd, 'kickoff_at'),
      home_penalties: hp != null && ap != null ? hp : null,
      away_penalties: hp != null && ap != null ? ap : null,
    })
    .eq('id', id)
  if (error) return { error: friendly(error) }
  refresh()
  return { ok: 'Match updated.' }
}

export async function addMatchEvent(_: State, fd: FormData): Promise<State> {
  const { supabase, user } = await requireUser()
  if (!user) return { error: 'Sign in first.' }
  const matchId = str(fd, 'match_id')
  const teamId = str(fd, 'team_id')
  const type = str(fd, 'type') as MatchEventType | null
  if (!matchId || !teamId || !type || !EVENT_TYPES.includes(type)) return { error: 'Pick a team and an event.' }
  const memberId = str(fd, 'member_id')
  const assistId = str(fd, 'assist_member_id')
  if (assistId && assistId === memberId) return { error: 'A player can’t assist their own goal.' }

  const { error } = await supabase.from('match_events').insert({
    match_id: matchId,
    team_id: teamId,
    type,
    member_id: memberId,
    assist_member_id: type === 'goal' ? assistId : null,
    minute: int(fd, 'minute'),
  })
  if (error) return { error: friendly(error) }
  refresh()
  return { ok: 'Logged.' }
}

export async function deleteMatchEvent(eventId: string) {
  const { supabase } = await requireUser()
  await supabase.from('match_events').delete().eq('id', eventId)
  refresh()
}

export async function deleteMatch(matchId: string, backTo: string) {
  const { supabase } = await requireUser()
  await supabase.from('matches').delete().eq('id', matchId)
  refresh()
  redirect(/^\/(?![/\\])/.test(backTo) ? backTo : '/tournaments')
}
