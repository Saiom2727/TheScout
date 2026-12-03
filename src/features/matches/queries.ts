import 'server-only'
import { cache } from 'react'
import { getMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import type { EventRow, MatchRow } from '@/lib/sports/types'
import { EVENT_SELECT } from '@/features/teams/queries'
import { MATCH_SELECT } from './match-card'

export const getMatch = cache(async (id: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('matches')
    .select(`${MATCH_SELECT}, kind, created_by, logged_by_team, dispute_reason`)
    .eq('id', id)
    .maybeSingle()
  return data as unknown as
    | (MatchRow & {
        kind: 'competition' | 'friendly' | 'pickup'
        created_by: string | null
        logged_by_team: string | null
        dispute_reason: string | null
      })
    | null
})

export const getMatchEvents = cache(async (matchId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('match_events')
    .select(EVENT_SELECT)
    .eq('match_id', matchId)
    .is('voided_at', null)
    .order('minute', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
  return (data ?? []) as unknown as EventRow[]
})

/** What the viewer may do on this match: 'organizer' (everything), 'scorer', or null. */
export const getMatchPermission = cache(
  async (match: { id: string; edition_id: string | null; kind: string; created_by: string | null }) => {
    const me = await getMe()
    if (!me) return null
    const supabase = await createClient()
    if (match.edition_id) {
      const { data } = await supabase
        .from('competition_staff')
        .select('role')
        .eq('edition_id', match.edition_id)
        .eq('profile_id', me.id)
        .maybeSingle()
      if (!data) return null
      return data.role === 'organizer' ? 'organizer' : 'scorer'
    }
    return match.created_by === me.id ? 'organizer' : null
  },
)

export const getActivePlayers = cache(async (teamId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('team_memberships')
    .select('id, display_name, jersey_number')
    .eq('team_id', teamId)
    .eq('role', 'player')
    .eq('status', 'active')
    .order('jersey_number', { ascending: true, nullsFirst: false })
  return data ?? []
})
