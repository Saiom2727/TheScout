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

export type FeedPhoto = Pick<MatchPhoto, 'id' | 'path' | 'caption' | 'width' | 'height'>
export type FeedGoal = {
  side: 'home' | 'away'
  name: string
  minute: number | null
  og: boolean
  pen: boolean
}
export type ResultMatch = MatchRow & {
  finalized_at: string
  photos: FeedPhoto[]
  photoCount: number
  goals: FeedGoal[]
}

/** Teams the viewer plays for or runs, and tournaments they staff: the "My teams" feed filter. */
export const getMyFeedScope = cache(async () => {
  const me = await getMe()
  if (!me) return { teamIds: [] as string[], editionIds: [] as string[] }
  const supabase = await createClient()
  const [{ data: orgs }, { data: squads }, { data: staff }] = await Promise.all([
    supabase.from('organization_members').select('org_id').eq('profile_id', me.id),
    supabase.from('team_memberships').select('team_id').eq('profile_id', me.id).eq('status', 'active'),
    supabase.from('competition_staff').select('edition_id').eq('profile_id', me.id),
  ])
  const orgIds = (orgs ?? []).map((o) => o.org_id)
  const { data: orgTeams } = orgIds.length
    ? await supabase.from('teams').select('id').in('org_id', orgIds)
    : { data: [] as { id: string }[] }
  return {
    teamIds: [...new Set([...(squads ?? []).map((s) => s.team_id), ...(orgTeams ?? []).map((t) => t.id)])],
    editionIds: (staff ?? []).map((s) => s.edition_id),
  }
})

/**
 * Latest finished results, newest first, with goalscorers and up to
 * `photosPerMatch` photos each (plus the album size). `before` pages by
 * finalized_at; `mine` limits to the viewer's teams and tournaments.
 */
export async function getLatestResults(opts: {
  before?: string
  mine?: boolean
  limit: number
  photosPerMatch?: number
}): Promise<ResultMatch[]> {
  const supabase = await createClient()
  let q = supabase
    .from('matches')
    .select(`${MATCH_SELECT}, finalized_at`)
    .eq('status', 'finished')
    .neq('trust', 'void')
    .not('finalized_at', 'is', null)
    .order('finalized_at', { ascending: false })
    .limit(opts.limit)
  if (opts.before) q = q.lt('finalized_at', opts.before)
  if (opts.mine) {
    const { teamIds, editionIds } = await getMyFeedScope()
    const ors = [
      teamIds.length && `home_team_id.in.(${teamIds.join(',')})`,
      teamIds.length && `away_team_id.in.(${teamIds.join(',')})`,
      editionIds.length && `edition_id.in.(${editionIds.join(',')})`,
    ].filter(Boolean)
    if (!ors.length) return []
    q = q.or(ors.join(','))
  }
  const { data } = await q
  const matches = (data ?? []) as unknown as (MatchRow & { finalized_at: string })[]
  if (!matches.length) return []
  const ids = matches.map((m) => m.id)

  const [{ data: photos }, { data: events }] = await Promise.all([
    supabase
      .from('match_photos')
      .select('id, match_id, path, caption, width, height')
      .in('match_id', ids)
      .order('created_at'),
    supabase
      .from('match_events')
      .select(
        'match_id, team_id, type, minute, scorer:team_memberships!match_events_membership_id_fkey(display_name)',
      )
      .in('match_id', ids)
      .in('type', ['goal', 'penalty_goal', 'own_goal'])
      .is('voided_at', null)
      .order('minute', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true }),
  ])

  const cap = opts.photosPerMatch ?? 10
  return matches.map((m) => {
    const album = (photos ?? []).filter((p) => p.match_id === m.id)
    // Goals logged without a scorer add nothing to a feed post: the score says it.
    const goals = (events ?? [])
      .filter((e) => e.match_id === m.id && e.scorer)
      .map((e): FeedGoal => {
        const forTeam = e.type === 'own_goal' ? (e.team_id === m.home.id ? m.away.id : m.home.id) : e.team_id
        const scorer = e.scorer as unknown as { display_name: string }
        return {
          side: forTeam === m.home.id ? 'home' : 'away',
          name: scorer.display_name,
          minute: e.minute,
          og: e.type === 'own_goal',
          pen: e.type === 'penalty_goal',
        }
      })
    return {
      ...m,
      photos: album.slice(0, cap).map(({ match_id: _, ...p }) => p),
      photoCount: album.length,
      goals,
    }
  })
}
