import 'server-only'
import { cache } from 'react'
import { getMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import { getMyManagedTeams } from '@/features/teams/queries'

export const getUnreadNotificationCount = cache(async () => {
  const me = await getMe()
  if (!me) return 0
  const supabase = await createClient()
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('recipient_id', me.id)
    .is('read_at', null)
  return count ?? 0
})

export type NotificationRow = {
  id: string
  kind: string
  read_at: string | null
  created_at: string
  match_id: string | null
  actor: { actor: { handle: string; display_name: string } } | null
  team: { slug: string; name: string } | null
  edition: { slug: string; season_label: string; competition: { name: string } } | null
}

export const getNotifications = cache(async () => {
  const me = await getMe()
  if (!me) return []
  const supabase = await createClient()
  const { data } = await supabase
    .from('notifications')
    .select(
      `id, kind, read_at, created_at, match_id,
       actor:profiles!notifications_actor_id_fkey(actor:actors!profiles_actor_id_fkey(handle, display_name)),
       team:teams!notifications_team_id_fkey(slug, name),
       edition:competition_editions!notifications_edition_id_fkey(slug, season_label, competition:competitions(name))`,
    )
    .eq('recipient_id', me.id)
    .order('created_at', { ascending: false })
    .limit(50)
  return (data ?? []) as unknown as NotificationRow[]
})

/** Things waiting for the viewer's answer, read from current state (not from notifications). */
export const getMyPendingActions = cache(async () => {
  const me = await getMe()
  if (!me) return { teamInvites: [], entryInvites: [], friendlies: [] }
  const supabase = await createClient()
  const myTeams = await getMyManagedTeams()
  const myTeamIds = myTeams.map((t) => t.id)

  const [{ data: teamInvites }, { data: entryInvites }, { data: friendlies }] = await Promise.all([
    supabase
      .from('team_memberships')
      .select(
        'id, role, jersey_number, team:teams!inner(slug, name, short_name, primary_color, secondary_color, kit_pattern, logo_path)',
      )
      .eq('profile_id', me.id)
      .eq('status', 'invited')
      .order('created_at', { ascending: false }),
    myTeamIds.length
      ? supabase
          .from('entry_invites')
          .select(
            'id, group_label, team:teams!inner(id, name), edition:competition_editions!inner(slug, season_label, competition:competitions(name))',
          )
          .eq('status', 'invited')
          .in('team_id', myTeamIds)
      : Promise.resolve({ data: [] }),
    myTeamIds.length
      ? supabase
          .from('matches')
          .select(
            `id, kickoff_at, home_score, away_score, logged_by_team, created_by, home_team_id, away_team_id,
             home:teams!matches_home_team_id_fkey(name), away:teams!matches_away_team_id_fkey(name)`,
          )
          .eq('kind', 'friendly')
          .eq('trust', 'pending')
          .or(`home_team_id.in.(${myTeamIds.join(',')}),away_team_id.in.(${myTeamIds.join(',')})`)
      : Promise.resolve({ data: [] }),
  ])

  type F = {
    id: string
    kickoff_at: string | null
    home_score: number
    away_score: number
    logged_by_team: string | null
    created_by: string | null
    home_team_id: string
    away_team_id: string
    home: { name: string }
    away: { name: string }
  }
  const toConfirm = ((friendlies ?? []) as unknown as F[]).filter((m) => {
    if (!m.logged_by_team || m.created_by === me.id) return false
    const opp = m.logged_by_team === m.home_team_id ? m.away_team_id : m.home_team_id
    return myTeamIds.includes(opp)
  })

  return {
    teamInvites: (teamInvites ?? []) as unknown as {
      id: string
      role: string
      jersey_number: number | null
      team: { slug: string; name: string; short_name: string | null; primary_color: string }
    }[],
    entryInvites: (entryInvites ?? []) as unknown as {
      id: string
      group_label: string | null
      team: { id: string; name: string }
      edition: { slug: string; season_label: string; competition: { name: string } }
    }[],
    friendlies: toConfirm,
  }
})
