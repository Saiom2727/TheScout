import 'server-only'
import { cache } from 'react'
import { getMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import { matchWinner } from '@/lib/sports/standings'
import type { EventRow, MatchRow } from '@/lib/sports/types'
import { MATCH_SELECT } from '@/features/matches/match-card'

export const getTeamBySlug = cache(async (slug: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('teams')
    .select(
      'id, org_id, slug, name, short_name, kind, sport, age_group, city, primary_color, secondary_color, kit_pattern, logo_path, org:organizations!inner(id, kind, actor:actors!organizations_actor_id_fkey!inner(id, handle, display_name))',
    )
    .eq('slug', slug.toLowerCase())
    .maybeSingle()
  return data
})

export const ROSTER_SELECT = `
  id, team_id, profile_id, claim_profile_id, display_name, role, staff_title, jersey_number, position,
  is_captain, status, started_on, ended_on,
  person:profiles!team_memberships_profile_id_fkey(actor:actors!profiles_actor_id_fkey!inner(handle, avatar_color, avatar_path)),
  claimant:profiles!team_memberships_claim_profile_id_fkey(actor:actors!profiles_actor_id_fkey!inner(handle, display_name))
` as const

export const getRoster = cache(async (teamId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('team_memberships')
    .select(ROSTER_SELECT)
    .eq('team_id', teamId)
    .in('status', ['active', 'left', 'removed'])
    .order('jersey_number', { ascending: true, nullsFirst: false })
    .order('display_name')
  return data ?? []
})

export type RosterRow = Awaited<ReturnType<typeof getRoster>>[number]

export const getTeamMatches = cache(async (teamId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('matches')
    .select(MATCH_SELECT)
    .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
    .order('kickoff_at', { ascending: false, nullsFirst: false })
    .limit(60)
  return (data ?? []) as unknown as MatchRow[]
})

/**
 * Won / drawn / lost over every finished match (not just the latest ones the
 * fixture lists show). Any finished result counts, whatever its trust, except void.
 */
export const getTeamRecord = cache(async (teamId: string) => {
  const supabase = await createClient()
  const record = { W: 0, D: 0, L: 0 }
  const PAGE = 1000 // PostgREST max_rows
  for (let from = 0; ; from += PAGE) {
    const { data } = await supabase
      .from('matches')
      .select('id, status, home_team_id, away_team_id, home_score, away_score, home_pens, away_pens')
      .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
      .eq('status', 'finished')
      .neq('trust', 'void')
      .order('id')
      .range(from, from + PAGE - 1)
    const rows = data ?? []
    for (const m of rows) {
      const w = matchWinner(m)
      const side = m.home_team_id === teamId ? 'home' : 'away'
      if (w === 'draw') record.D++
      else if (w === side) record.W++
      else record.L++
    }
    if (rows.length < PAGE) break
  }
  return record
})

export const EVENT_SELECT = `
  id, match_id, team_id, type, minute,
  scorer:team_memberships!match_events_membership_id_fkey(id, display_name, jersey_number, profile_id),
  assist:team_memberships!match_events_assist_membership_id_fkey(id, display_name, jersey_number, profile_id)
` as const

export const getTeamEvents = cache(async (teamId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('match_events')
    .select(`${EVENT_SELECT}, match:matches!inner(status)`)
    .eq('team_id', teamId)
    .in('match.status', ['live', 'finished'])
    .is('voided_at', null)
    .limit(2000)
  return (data ?? []) as unknown as EventRow[]
})

/** Can the viewer manage this team's roster (owner/admin/manager of its org)? */
export const canManageTeam = cache(async (orgId: string) => {
  const me = await getMe()
  if (!me) return false
  const supabase = await createClient()
  const { data } = await supabase
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('profile_id', me.id)
    .maybeSingle()
  return !!data && ['owner', 'admin', 'manager'].includes(data.role)
})

/** Teams the viewer can manage (for entering competitions etc). */
export const getMyManagedTeams = cache(async () => {
  const me = await getMe()
  if (!me) return []
  const supabase = await createClient()
  const { data: orgs } = await supabase
    .from('organization_members')
    .select('org_id')
    .eq('profile_id', me.id)
    .in('role', ['owner', 'admin', 'manager'])
  const ids = (orgs ?? []).map((o) => o.org_id)
  if (!ids.length) return []
  const { data } = await supabase
    .from('teams')
    .select(
      'id, slug, name, short_name, primary_color, secondary_color, kit_pattern, logo_path, city, age_group',
    )
    .in('org_id', ids)
    .order('name')
  return data ?? []
})

/** The team a typed opponent means: its slug (picked from the suggestions) or its exact name. */
export async function getTeamForPoster(slugOrName: string) {
  const bySlug = await getTeamBySlug(slugOrName)
  if (bySlug) return bySlug
  const supabase = await createClient()
  const { data } = await supabase
    .from('teams')
    .select('id, name, short_name, primary_color, secondary_color, kit_pattern, logo_path')
    .eq('name', slugOrName)
    .limit(1)
    .maybeSingle()
  return data
}

/** Open invites (status 'invited') for the Manage page. */
export const getOpenTeamInvites = cache(async (teamId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('team_memberships')
    .select(
      'id, display_name, role, person:profiles!team_memberships_profile_id_fkey(actor:actors!profiles_actor_id_fkey!inner(handle))',
    )
    .eq('team_id', teamId)
    .eq('status', 'invited')
    .order('created_at', { ascending: false })
  return (data ?? []) as unknown as {
    id: string
    display_name: string
    role: string
    person: { actor: { handle: string } } | null
  }[]
})

/** People who run the team (its organisation's members), and the viewer's own role. */
export const getTeamAdmins = cache(async (orgId: string) => {
  const me = await getMe()
  const supabase = await createClient()
  const { data } = await supabase
    .from('organization_members')
    .select(
      'profile_id, role, profile:profiles!organization_members_profile_id_fkey!inner(actor:actors!profiles_actor_id_fkey!inner(handle, display_name, avatar_color))',
    )
    .eq('org_id', orgId)
    .order('created_at')
  const rows = (data ?? []) as unknown as {
    profile_id: string
    role: 'owner' | 'admin' | 'manager' | 'editor' | 'scorekeeper'
    profile: { actor: { handle: string; display_name: string; avatar_color: string } }
  }[]
  return { admins: rows, myRole: rows.find((r) => r.profile_id === me?.id)?.role ?? null }
})

/**
 * For the team's admins: friendlies still waiting for an answer. `toConfirm`:
 * the other team logged it and this team should confirm (unless the viewer
 * logged it themselves). `waiting`: this team logged it.
 */
export const getTeamPendingFriendlies = cache(async (teamId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('matches')
    .select(`${MATCH_SELECT}, logged_by_team, created_by`)
    .eq('kind', 'friendly')
    .eq('trust', 'pending')
    .not('logged_by_team', 'is', null)
    .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
    .order('kickoff_at', { ascending: false, nullsFirst: false })
    .limit(30)
  const rows = (data ?? []) as unknown as (MatchRow & { logged_by_team: string; created_by: string | null })[]
  return {
    toConfirm: rows.filter((m) => m.logged_by_team !== teamId),
    waiting: rows.filter((m) => m.logged_by_team === teamId),
  }
})
