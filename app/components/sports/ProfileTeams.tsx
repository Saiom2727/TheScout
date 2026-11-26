import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'
import { TEAM_LITE } from '@/lib/sports/queries'
import type { TeamLite } from '@/lib/sports/types'
import TeamBadge from './TeamBadge'

type Row = {
  id: string
  role: 'player' | 'coach' | 'staff'
  staff_title: string | null
  jersey_number: number | null
  position: string | null
  is_captain: boolean
  team: TeamLite
}

/** "Teams & stats" card for a personal profile. Renders nothing if the person isn't on any roster. */
export default async function ProfileTeams({ profileId }: { profileId: string }) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('team_members')
    .select(`id, role, staff_title, jersey_number, position, is_captain, team:teams(${TEAM_LITE})`)
    .eq('profile_id', profileId)
    .eq('active', true)
  const rows = (data ?? []) as unknown as Row[]
  if (!rows.length) return null

  const playerIds = rows.filter((r) => r.role === 'player').map((r) => r.id)
  let goals = 0, assists = 0, yellow = 0, red = 0
  if (playerIds.length) {
    const list = playerIds.join(',')
    const { data: events } = await supabase
      .from('match_events')
      .select('type, member_id, assist_member_id')
      .or(`member_id.in.(${list}),assist_member_id.in.(${list})`)
    for (const e of events ?? []) {
      const mine = playerIds.includes(e.member_id)
      if (mine && (e.type === 'goal' || e.type === 'penalty_goal')) goals++
      if (mine && e.type === 'yellow_card') yellow++
      if (mine && e.type === 'red_card') red++
      if (playerIds.includes(e.assist_member_id) && e.type === 'goal') assists++
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between bg-ink px-6 py-4 text-white">
        <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">Teams & stats</h2>
        {playerIds.length > 0 && (
          <div className="flex gap-4 text-center">
            {[['Goals', goals], ['Assists', assists], ['Cards', yellow + red]].map(([k, v]) => (
              <div key={k}>
                <div className="font-display text-2xl font-extrabold leading-none text-volt tabular-nums">{v}</div>
                <div className="text-[9px] font-bold uppercase tracking-widest text-white/50">{k}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      <ul className="divide-y divide-ink/5">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/teams/${r.team.slug}`} className="flex items-center gap-3 px-6 py-3 hover:bg-paper">
              <TeamBadge name={r.team.name} shortName={r.team.short_name} logoUrl={r.team.logo_url} color={r.team.primary_color} size="md" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{r.team.name}</div>
                <div className="text-xs font-bold uppercase tracking-wider text-ink/40">
                  {r.role === 'player'
                    ? ['Player', r.position, r.jersey_number != null ? `#${r.jersey_number}` : null, r.is_captain ? 'Captain' : null].filter(Boolean).join(' · ')
                    : r.staff_title || (r.role === 'coach' ? 'Coach' : 'Staff')}
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
