import 'server-only'
import { cache } from 'react'
import { getMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'

export type ActorCard = {
  id: string
  kind: 'person' | 'organization'
  handle: string
  display_name: string
  bio: string | null
  avatar_color: string
  verified_at: string | null
}

export const getActorByHandle = cache(async (handle: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('actors')
    .select('id, kind, handle, display_name, bio, avatar_color, verified_at')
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
      'id, role, staff_title, jersey_number, position, is_captain, status, started_on, ended_on, team:teams!inner(id, slug, name, short_name, primary_color)',
    )
    .eq('profile_id', profileId)
    .in('status', ['active', 'left', 'removed'])
    .order('started_on', { ascending: false })
  return data ?? []
})

/** Match-event totals across every roster spot ever linked to this person. */
export const getPersonCareerTotals = cache(async (membershipIds: string[]) => {
  if (membershipIds.length === 0) return { goals: 0, assists: 0, yellow: 0, red: 0, apps: 0 }
  const supabase = await createClient()
  const ids = membershipIds.join(',')
  const { data } = await supabase
    .from('match_events')
    .select('type, membership_id, assist_membership_id, match_id')
    .is('voided_at', null)
    .or(`membership_id.in.(${ids}),assist_membership_id.in.(${ids})`)
  const mine = new Set(membershipIds)
  const totals = { goals: 0, assists: 0, yellow: 0, red: 0, apps: 0 }
  const matches = new Set<string>()
  for (const e of data ?? []) {
    if (e.membership_id && mine.has(e.membership_id)) {
      matches.add(e.match_id)
      if (e.type === 'goal' || e.type === 'penalty_goal') totals.goals++
      if (e.type === 'yellow_card') totals.yellow++
      if (e.type === 'red_card' || e.type === 'second_yellow') totals.red++
    }
    if (e.assist_membership_id && mine.has(e.assist_membership_id) && e.type === 'goal') {
      totals.assists++
      matches.add(e.match_id)
    }
  }
  totals.apps = matches.size // matches with at least one event (lineups arrive later)
  return totals
})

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
