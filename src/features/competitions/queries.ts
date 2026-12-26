import 'server-only'
import { cache } from 'react'
import { getMe } from '@/lib/auth/viewer'
import { getMyManagedTeams } from '@/features/teams/queries'
import { createClient } from '@/lib/supabase/server'
import type { EventRow, MatchRow, TeamLite } from '@/lib/sports/types'
import { MATCH_SELECT } from '@/features/matches/match-card'
import { tournamentAwards } from '@/lib/sports/awards'
import type { MatchPhoto } from '@/features/matches/queries'

export const getEditionBySlug = cache(async (slug: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('competition_editions')
    .select(
      '*, competition:competitions!inner(id, name, org:organizations(actor:actors!organizations_actor_id_fkey!inner(handle, display_name)))',
    )
    .eq('slug', slug.toLowerCase())
    .maybeSingle()
  return data
})

export type Edition = NonNullable<Awaited<ReturnType<typeof getEditionBySlug>>>

export const getEntries = cache(async (editionId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('entries')
    .select('group_label, team:teams!inner(id, slug, name, short_name, primary_color, logo_path)')
    .eq('edition_id', editionId)
  return ((data ?? []) as { group_label: string | null; team: TeamLite }[]).sort(
    (a, b) =>
      (a.group_label ?? '').localeCompare(b.group_label ?? '') || a.team.name.localeCompare(b.team.name),
  )
})

/** Knockout seeding, best seed first. */
export const getBracketSeeds = cache(async (editionId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('bracket_seeds')
    .select('seed, team:teams!inner(id, slug, name, short_name, primary_color, logo_path)')
    .eq('edition_id', editionId)
    .order('seed')
  return ((data ?? []) as unknown as { seed: number; team: TeamLite }[]).map((r) => r.team)
})

/** Teams the viewer manages that are already entered in this tournament. */
export const getMyTeamsInEdition = cache(async (editionId: string) => {
  const [mine, entries] = await Promise.all([getMyManagedTeams(), getEntries(editionId)])
  const entered = new Set(entries.map((x) => x.team.id))
  return mine.filter((t) => entered.has(t.id))
})

export const getEditionMatches = cache(async (editionId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('matches')
    .select(MATCH_SELECT)
    .eq('edition_id', editionId)
    .order('kickoff_at', { ascending: true, nullsFirst: false })
    .order('round_label')
  return (data ?? []) as unknown as MatchRow[]
})

export const getEditionEvents = cache(async (editionId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('match_events')
    .select(
      `id, match_id, team_id, type, minute,
       scorer:team_memberships!match_events_membership_id_fkey(id, display_name, jersey_number, profile_id),
       assist:team_memberships!match_events_assist_membership_id_fkey(id, display_name, jersey_number, profile_id),
       match:matches!inner(edition_id)`,
    )
    .eq('match.edition_id', editionId)
    // Only played matches count (cancelled/postponed ones have their events voided too).
    .in('match.status', ['live', 'finished'])
    .is('voided_at', null)
    .limit(5000)
  return (data ?? []) as unknown as EventRow[]
})

export const getStaff = cache(async (editionId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('competition_staff')
    .select(
      'profile_id, role, profile:profiles!competition_staff_profile_id_fkey!inner(actor:actors!profiles_actor_id_fkey!inner(handle, display_name, avatar_color))',
    )
    .eq('edition_id', editionId)
  return data ?? []
})

/** 'organizer' | 'scorekeeper' | null for the viewer. */
export const getMyStaffRole = cache(async (editionId: string) => {
  const me = await getMe()
  if (!me) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('competition_staff')
    .select('role')
    .eq('edition_id', editionId)
    .eq('profile_id', me.id)
    .maybeSingle()
  return data?.role ?? null
})

export type Phase = 'upcoming' | 'live' | 'completed'

export function editionPhase(
  e: { starts_on: string | null; ends_on: string | null; concluded_at?: string | null },
  today = new Date().toISOString().slice(0, 10),
): Phase {
  if (e.concluded_at) return 'completed'
  if (e.ends_on && e.ends_on < today) return 'completed'
  if (e.starts_on && e.starts_on <= today) return 'live'
  return 'upcoming'
}

/** Open entry invites (organisers' view). */
export const getOpenEntryInvites = cache(async (editionId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('entry_invites')
    .select('id, group_label, team:teams!inner(name, slug)')
    .eq('edition_id', editionId)
    .eq('status', 'invited')
    .order('created_at', { ascending: false })
  return (data ?? []) as unknown as {
    id: string
    group_label: string | null
    team: { name: string; slug: string }
  }[]
})

/** The organisers' invite link code, or null when there is none. */
export const getInviteCode = cache(async (editionId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('edition_invite_links')
    .select('code')
    .eq('edition_id', editionId)
    .maybeSingle()
  return data?.code ?? null
})

/** Tournament details for an invite link (works signed out). */
export const getEditionForInvite = cache(async (code: string) => {
  const supabase = await createClient()
  const { data } = await supabase.rpc('edition_for_invite', { p_code: code })
  return data?.[0] ?? null
})

/** Tournaments these teams won (concluded editions with a champion), newest first. */
export const getTitles = cache(async (teamIds: readonly string[]) => {
  if (teamIds.length === 0) return []
  const supabase = await createClient()
  const { data } = await supabase
    .from('competition_editions')
    .select(
      'id, slug, season_label, starts_on, concluded_at, champion_team_id, competition:competitions(name)',
    )
    .in('champion_team_id', [...teamIds])
    .not('concluded_at', 'is', null)
    .order('concluded_at', { ascending: false })
  return data ?? []
})
export type Title = Awaited<ReturnType<typeof getTitles>>[number]

/** Champion + awards for a concluded tournament (tournament home and its share cards). */
export const getConcludedSummary = cache(
  async (e: { id: string; champion_team_id: string | null; bracket_size: number | null }) => {
    const [entries, events, matches] = await Promise.all([
      getEntries(e.id),
      getEditionEvents(e.id),
      getEditionMatches(e.id),
    ])
    const teams = entries.map((x) => x.team)
    return {
      champion: teams.find((t) => t.id === e.champion_team_id) ?? null,
      awards: tournamentAwards(teams, matches, events, e.champion_team_id, e.bracket_size),
      teams: new Map(teams.map((t) => [t.id, t])),
    }
  },
)

const REQUEST_SELECT =
  'id, team_id, team_name, contact_name, phone, note, status, created_at, team:teams(id, slug, name, short_name, primary_color, logo_path), requester:profiles!entry_requests_requested_by_fkey(actor:actors!profiles_actor_id_fkey(handle, display_name))'

/** Pending join requests (organisers only: RLS hides phone numbers from everyone else). */
export const getEntryRequests = cache(async (editionId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('entry_requests')
    .select(REQUEST_SELECT)
    .eq('edition_id', editionId)
    .eq('status', 'pending')
    .order('created_at')
  return data ?? []
})
export type EntryRequest = Awaited<ReturnType<typeof getEntryRequests>>[number]

/** The signed-in person's latest request to join this tournament. */
export const getMyEntryRequest = cache(async (editionId: string) => {
  const me = await getMe()
  if (!me) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('entry_requests')
    .select('id, status, team_name, team:teams(name)')
    .eq('edition_id', editionId)
    .eq('requested_by', me.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data
})

/** The tournament's behind-the-scenes album, oldest first, with who posted each photo. */
export async function getTournamentPhotos(editionId: string): Promise<MatchPhoto[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('edition_photos')
    .select(
      'id, path, caption, width, height, created_at, uploaded_by, profile:profiles!edition_photos_uploaded_by_fkey(actor:actors!profiles_actor_id_fkey(handle, display_name))',
    )
    .eq('edition_id', editionId)
    .order('created_at')
  return (data ?? []).map(({ profile, ...p }) => ({ ...p, uploader: profile?.actor ?? null }))
}

/** What the viewer may do with the tournament's photos (the DB enforces the same rules). */
export async function getTournamentPhotoRights(
  editionId: string,
): Promise<{ canAdd: boolean; canModerate: boolean; meId: string | null }> {
  const me = await getMe()
  if (!me) return { canAdd: false, canModerate: false, meId: null }
  const supabase = await createClient()
  const { data } = await supabase.rpc('edition_photo_rights', { p_edition: editionId }).single()
  const r = data as { can_add: boolean | null; can_moderate: boolean | null } | null
  return { canAdd: !!r?.can_add, canModerate: !!r?.can_moderate, meId: me.id }
}
