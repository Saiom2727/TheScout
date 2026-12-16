import 'server-only'
import { cache } from 'react'
import { getMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import { MATCH_SELECT } from '@/features/matches/match-card'
import type { MatchRow } from '@/lib/sports/types'

export type ActorCard = {
  id: string
  kind: 'person' | 'organization'
  handle: string
  display_name: string
  bio: string | null
  avatar_color: string
  avatar_path: string | null
  verified_at: string | null
}

export const getActorByHandle = cache(async (handle: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('actors')
    .select('id, kind, handle, display_name, bio, avatar_color, avatar_path, verified_at')
    .eq('handle', handle.toLowerCase())
    .maybeSingle()
  return data as ActorCard | null
})

export const getPerson = cache(async (handle: string) => {
  const actor = await getActorByHandle(handle)
  if (!actor || actor.kind !== 'person') return null
  const supabase = await createClient()
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, sport, primary_position, city, country, created_at, person_roles(role)')
    .eq('actor_id', actor.id)
    .single()
  if (!profile) return null
  return { actor, profile, roles: profile.person_roles.map((r) => r.role) }
})

export const getFollowCounts = cache(async (actorId: string, profileId?: string) => {
  const supabase = await createClient()
  const [followers, following] = await Promise.all([
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('followee_actor_id', actorId),
    profileId
      ? supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_profile_id', profileId)
      : Promise.resolve({ count: null }),
  ])
  return { followers: followers.count ?? 0, following: following.count ?? 0 }
})

export const isFollowing = cache(async (actorId: string) => {
  const me = await getMe()
  if (!me) return false
  const supabase = await createClient()
  const { count } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('follower_profile_id', me.id)
    .eq('followee_actor_id', actorId)
  return (count ?? 0) > 0
})

/** Teams a person is (or was) on, newest first. */
export const getPersonMemberships = cache(async (profileId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('team_memberships')
    .select(
      'id, role, staff_title, jersey_number, position, is_captain, status, started_on, ended_on, team:teams!inner(id, slug, name, short_name, primary_color, logo_path)',
    )
    .eq('profile_id', profileId)
    .in('status', ['active', 'left', 'removed'])
    .order('started_on', { ascending: false })
  return data ?? []
})

/** Match-event totals across every roster spot ever linked to this person. */
export type StatBucket = 'verified' | 'confirmed' | 'pending'
/** `matches` = matches with a goal, assist or card by this person: only used to pick the default tab, never shown as appearances. */
export type CareerTotals = { goals: number; assists: number; yellow: number; red: number; matches: number }
const BUCKET_OF: Record<string, StatBucket | undefined> = {
  verified: 'verified',
  confirmed: 'confirmed',
  pending: 'pending',
  disputed: 'pending',
}

/** Career totals per trust bucket (Verified / Confirmed / Pending); never blended. */
export const getPersonCareerTotals = cache(async (membershipIds: string[]) => {
  const empty = (): CareerTotals => ({ goals: 0, assists: 0, yellow: 0, red: 0, matches: 0 })
  const out: Record<StatBucket, CareerTotals> = { verified: empty(), confirmed: empty(), pending: empty() }
  if (membershipIds.length === 0) return out
  const supabase = await createClient()
  const ids = membershipIds.join(',')
  const { data } = await supabase
    .from('match_events')
    .select('type, membership_id, assist_membership_id, match_id, match:matches!inner(trust)')
    .in('match.status', ['live', 'finished'])
    .is('voided_at', null)
    .or(`membership_id.in.(${ids}),assist_membership_id.in.(${ids})`)
  const mine = new Set(membershipIds)
  const seen: Record<StatBucket, Set<string>> = {
    verified: new Set(),
    confirmed: new Set(),
    pending: new Set(),
  }
  for (const e of (data ?? []) as unknown as {
    type: string
    membership_id: string | null
    assist_membership_id: string | null
    match_id: string
    match: { trust: string }
  }[]) {
    const b = BUCKET_OF[e.match.trust]
    if (!b) continue // void
    const t = out[b]
    if (e.membership_id && mine.has(e.membership_id)) {
      seen[b].add(e.match_id)
      if (e.type === 'goal' || e.type === 'penalty_goal') t.goals++
      if (e.type === 'yellow_card') t.yellow++
      if (e.type === 'red_card' || e.type === 'second_yellow') t.red++
    }
    if (e.assist_membership_id && mine.has(e.assist_membership_id) && e.type === 'goal') {
      t.assists++
      seen[b].add(e.match_id)
    }
  }
  for (const b of ['verified', 'confirmed', 'pending'] as const) out[b].matches = seen[b].size
  return out
})

/** Highest-trust bucket that has anything in it. */
export function defaultBucket(t: Record<StatBucket, CareerTotals>): StatBucket {
  return (['verified', 'confirmed', 'pending'] as const).find((b) => t[b].matches > 0) ?? 'verified'
}

export async function getMyPrivate() {
  const me = await getMe()
  if (!me) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('profile_private')
    .select('date_of_birth')
    .eq('profile_id', me.id)
    .maybeSingle()
  return data
}

/** Organisations where the signed-in person has a given permission-bearing role. */
export const getMyOrgs = cache(async () => {
  const me = await getMe()
  if (!me) return []
  const supabase = await createClient()
  const { data } = await supabase
    .from('organization_members')
    .select(
      'role, org:organizations!inner(id, kind, primary_color, actor:actors!inner(id, handle, display_name))',
    )
    .eq('profile_id', me.id)
  return data ?? []
})

/** What a person did in one match: counts per event type (assists counted separately). */
export type MatchInvolvement = {
  goals: number
  assists: number
  ownGoals: number
  penMisses: number
  yellow: number
  red: number
  motm: boolean
}

const PLAYED = ['live', 'finished'] as const

/**
 * "Involved": live/finished, non-void matches where one of these roster spots
 * scored, assisted, was booked or was named player of the match. Not appearances:
 * there are no line-ups, so a game without an event isn't here (KI-114).
 */
export const getPersonInvolvedMatches = cache(async (membershipIds: string[]) => {
  if (membershipIds.length === 0) return []
  const supabase = await createClient()
  const ids = membershipIds.join(',')
  const { data: events } = await supabase
    .from('match_events')
    .select('type, membership_id, assist_membership_id, match_id, match:matches!inner(status, trust)')
    .in('match.status', PLAYED)
    .neq('match.trust', 'void')
    .is('voided_at', null)
    .or(`membership_id.in.(${ids}),assist_membership_id.in.(${ids})`)
    .limit(5000)
  const mine = new Set(membershipIds)
  const byMatch = new Map<string, MatchInvolvement>()
  for (const e of (events ?? []) as unknown as {
    type: string
    membership_id: string | null
    assist_membership_id: string | null
    match_id: string
  }[]) {
    const t =
      byMatch.get(e.match_id) ??
      byMatch
        .set(e.match_id, {
          goals: 0,
          assists: 0,
          ownGoals: 0,
          penMisses: 0,
          yellow: 0,
          red: 0,
          motm: false,
        })
        .get(e.match_id)!
    if (e.membership_id && mine.has(e.membership_id)) {
      if (e.type === 'goal' || e.type === 'penalty_goal') t.goals++
      if (e.type === 'own_goal') t.ownGoals++
      if (e.type === 'penalty_miss') t.penMisses++
      if (e.type === 'yellow_card') t.yellow++
      if (e.type === 'red_card' || e.type === 'second_yellow') t.red++
      if (e.type === 'motm') t.motm = true
    }
    if (e.assist_membership_id && mine.has(e.assist_membership_id) && e.type === 'goal') t.assists++
  }
  if (byMatch.size === 0) return []
  const { data: matches } = await supabase
    .from('matches')
    .select(MATCH_SELECT)
    .in('id', [...byMatch.keys()])
    .order('kickoff_at', { ascending: false })
    .limit(100)
  return ((matches ?? []) as unknown as MatchRow[]).map((match) => ({
    match,
    involvement: byMatch.get(match.id)!,
  }))
})

/**
 * "Team while in squad": live/finished, non-void matches of a team this person
 * was a player on, kicked off between the day they joined and the day they left.
 * The team's games, not the person's appearances: they may not have played.
 */
export const getPersonSquadMatches = cache(
  async (spots: { team: { id: string }; started_on: string | null; ended_on: string | null }[]) => {
    if (spots.length === 0) return []
    const supabase = await createClient()
    const teams = [...new Set(spots.map((s) => s.team.id))].join(',')
    const { data } = await supabase
      .from('matches')
      .select(`${MATCH_SELECT}, home_team_id, away_team_id`)
      .in('status', PLAYED)
      .neq('trust', 'void')
      .or(`home_team_id.in.(${teams}),away_team_id.in.(${teams})`)
      .order('kickoff_at', { ascending: false })
      .limit(300)
    const rows = (data ?? []) as unknown as (MatchRow & { home_team_id: string; away_team_id: string })[]
    return rows
      .filter((m) => {
        const day = m.kickoff_at?.slice(0, 10)
        if (!day) return false
        return spots.some(
          (s) =>
            (s.team.id === m.home_team_id || s.team.id === m.away_team_id) &&
            (!s.started_on || s.started_on <= day) &&
            (!s.ended_on || s.ended_on >= day),
        )
      })
      .slice(0, 100)
  },
)
