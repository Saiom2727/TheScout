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

// Org roles holding 'team.manage_roster' (can_manage_team: lock, delete a friendly)
// and 'match.score_own' (can_score_match), from private.org_role_permissions.
const TEAM_MANAGER_ROLES = ['owner', 'admin', 'manager']
const SCORE_OWN_ROLES = ['owner', 'admin', 'manager', 'scorekeeper']

/**
 * What the viewer may do on this match: 'organizer' (everything), 'scorer', or null.
 * Mirrors the database: tournament staff for tournament matches; otherwise the
 * person who logged it, or the logging team's owners/admins/managers, run it
 * (lock_match, delete_friendly), and anyone with 'match.score_own' on the
 * logging team (either team if none logged it) can score it (can_score_match).
 */
export const getMatchPermission = cache(
  async (match: {
    id: string
    edition_id: string | null
    kind: string
    created_by: string | null
    logged_by_team: string | null
    home: { id: string }
    away: { id: string }
  }): Promise<'organizer' | 'scorer' | null> => {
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
    if (match.created_by === me.id) return 'organizer'
    if (match.kind === 'competition') return null
    const teamIds = match.logged_by_team ? [match.logged_by_team] : [match.home.id, match.away.id]
    const { data: teams } = await supabase.from('teams').select('org_id').in('id', teamIds)
    const orgIds = (teams ?? []).map((t) => t.org_id)
    if (!orgIds.length) return null
    const { data: memberships } = await supabase
      .from('organization_members')
      .select('role')
      .eq('profile_id', me.id)
      .in('org_id', orgIds)
    const roles = (memberships ?? []).map((m) => m.role as string)
    // Deleting a non-friendly match stays with its creator (matches delete policy).
    if (
      match.logged_by_team &&
      match.kind === 'friendly' &&
      roles.some((r) => TEAM_MANAGER_ROLES.includes(r))
    )
      return 'organizer'
    return roles.some((r) => SCORE_OWN_ROLES.includes(r)) ? 'scorer' : null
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

export type MatchPhoto = {
  id: string
  path: string
  caption: string | null
  width: number
  height: number
  created_at: string
  uploaded_by: string | null
  uploader: { handle: string; display_name: string } | null
}

/** The match's photo album, oldest first, with who posted each one. */
export async function getMatchPhotos(matchId: string): Promise<MatchPhoto[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('match_photos')
    .select(
      'id, path, caption, width, height, created_at, uploaded_by, profile:profiles!match_photos_uploaded_by_fkey(actor:actors!profiles_actor_id_fkey(handle, display_name))',
    )
    .eq('match_id', matchId)
    .order('created_at')
  return (data ?? []).map(({ profile, ...p }) => ({ ...p, uploader: profile?.actor ?? null }))
}

/** What the viewer may do with the match's photos (the DB enforces the same rules). */
export async function getMatchPhotoRights(
  matchId: string,
): Promise<{ canAdd: boolean; canModerate: boolean; meId: string | null }> {
  const me = await getMe()
  if (!me) return { canAdd: false, canModerate: false, meId: null }
  const supabase = await createClient()
  const { data } = await supabase.rpc('match_photo_rights', { p_match: matchId }).single()
  const r = data as { can_add: boolean | null; can_moderate: boolean | null } | null
  return { canAdd: !!r?.can_add, canModerate: !!r?.can_moderate, meId: me.id }
}
