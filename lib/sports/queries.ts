import { cache } from 'react'
import { createClient } from '@/utils/supabase/server'
import type { Match, MatchEvent, Team, TeamLite, TeamMember, Tournament } from './types'

export const TEAM_LITE = 'id, slug, name, short_name, logo_url, primary_color'

export const MATCH_SELECT = `
  id, tournament_id, round, kickoff_at, venue, status,
  home_score, away_score, home_penalties, away_penalties,
  home:teams!matches_home_team_id_fkey(${TEAM_LITE}),
  away:teams!matches_away_team_id_fkey(${TEAM_LITE}),
  tournament:tournaments(slug, name)
`

export const EVENT_SELECT = `
  id, match_id, team_id, member_id, assist_member_id, type, minute,
  scorer:team_members!match_events_member_id_fkey(id, display_name, jersey_number, profile_id),
  assist:team_members!match_events_assist_member_id_fkey(id, display_name, jersey_number, profile_id)
`

export const getViewer = cache(async () => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  return data.user
})

export const getTournamentBySlug = cache(async (slug: string) => {
  const supabase = await createClient()
  const { data } = await supabase.from('tournaments').select('*').eq('slug', slug).maybeSingle()
  return data as Tournament | null
})

export const getTournamentTeams = cache(async (tournamentId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('tournament_teams')
    .select(`group_name, team:teams(${TEAM_LITE})`)
    .eq('tournament_id', tournamentId)
  return ((data ?? []) as unknown as { group_name: string | null; team: TeamLite }[]).sort((a, b) =>
    (a.group_name ?? '').localeCompare(b.group_name ?? '') || a.team.name.localeCompare(b.team.name),
  )
})

export const getTournamentMatches = cache(async (tournamentId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('matches')
    .select(MATCH_SELECT)
    .eq('tournament_id', tournamentId)
    .order('kickoff_at', { ascending: true, nullsFirst: false })
  return (data ?? []) as unknown as Match[]
})

export const getTournamentEvents = cache(async (tournamentId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('match_events')
    .select(`${EVENT_SELECT}, match:matches!inner(tournament_id)`)
    .eq('match.tournament_id', tournamentId)
  return (data ?? []) as unknown as MatchEvent[]
})

export const getTeamBySlug = cache(async (slug: string) => {
  const supabase = await createClient()
  const { data } = await supabase.from('teams').select('*').eq('slug', slug).maybeSingle()
  return data as Team | null
})

export const getTeamMembers = cache(async (teamId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('team_members')
    .select('*')
    .eq('team_id', teamId)
    .eq('active', true)
    .order('jersey_number', { ascending: true, nullsFirst: false })
  return (data ?? []) as TeamMember[]
})

export const getTeamMatches = cache(async (teamId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('matches')
    .select(MATCH_SELECT)
    .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
    .order('kickoff_at', { ascending: false, nullsFirst: false })
    .limit(50)
  return (data ?? []) as unknown as Match[]
})

export const getMatch = cache(async (id: string) => {
  const supabase = await createClient()
  const { data } = await supabase.from('matches').select(MATCH_SELECT).eq('id', id).maybeSingle()
  return data as unknown as Match | null
})

export const getMatchEvents = cache(async (matchId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('match_events')
    .select(EVENT_SELECT)
    .eq('match_id', matchId)
    .order('minute', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
  return (data ?? []) as unknown as MatchEvent[]
})
