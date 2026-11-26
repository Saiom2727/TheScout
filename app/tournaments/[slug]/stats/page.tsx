import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Goal } from 'lucide-react'
import { getTournamentBySlug, getTournamentEvents, getTournamentTeams } from '@/lib/sports/queries'
import { computePlayerStats, type PlayerStatRow } from '@/lib/sports/standings'
import TeamBadge from '@/app/components/sports/TeamBadge'
import { EmptyState } from '@/app/components/sports/MatchCard'

export default async function StatsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const t = await getTournamentBySlug(slug)
  if (!t) notFound()
  const [events, teams] = await Promise.all([getTournamentEvents(t.id), getTournamentTeams(t.id)])
  const teamsById = new Map(teams.map((x) => [x.team.id, x.team]))
  const stats = computePlayerStats(events, teamsById)

  const scorers = stats.filter((s) => s.goals > 0).sort((a, b) => b.goals - a.goals || b.assists - a.assists)
  const assists = stats.filter((s) => s.assists > 0).sort((a, b) => b.assists - a.assists || b.goals - a.goals)
  const cards = stats.filter((s) => s.yellow + s.red > 0).sort((a, b) => b.red - a.red || b.yellow - a.yellow)

  if (!stats.length) {
    return <EmptyState icon={<Goal className="size-7" />} title="No stats yet" hint="Top scorers, assists and cards show up as the host logs match events." />
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Leaderboard title="Top scorers" rows={scorers} value={(r) => r.goals} unit="G" highlight />
      <Leaderboard title="Assists" rows={assists} value={(r) => r.assists} unit="A" />
      <Leaderboard
        title="Discipline"
        rows={cards}
        value={(r) => r.yellow + r.red}
        render={(r) => (
          <span className="flex items-center gap-1.5">
            {r.yellow > 0 && <span className="flex items-center gap-1"><span className="h-4 w-3 rounded-sm bg-yellow-400" />{r.yellow}</span>}
            {r.red > 0 && <span className="flex items-center gap-1"><span className="h-4 w-3 rounded-sm bg-live" />{r.red}</span>}
          </span>
        )}
      />
    </div>
  )
}

function Leaderboard({
  title,
  rows,
  value,
  unit,
  highlight,
  render,
}: {
  title: string
  rows: PlayerStatRow[]
  value: (r: PlayerStatRow) => number
  unit?: string
  highlight?: boolean
  render?: (r: PlayerStatRow) => React.ReactNode
}) {
  const leader = rows[0]
  return (
    <section className="card overflow-hidden">
      <h2 className="border-b border-ink/5 px-5 py-4 font-display text-xl font-extrabold uppercase">{title}</h2>
      {leader && highlight && (
        <div className="flex items-center gap-4 bg-ink px-5 py-5 text-white">
          <div className="font-display text-6xl font-extrabold italic leading-none text-volt tabular-nums">{value(leader)}</div>
          <div className="min-w-0">
            <PlayerName r={leader} className="text-lg font-bold text-white" />
            <div className="text-xs uppercase tracking-wider text-white/50">{leader.team?.name}</div>
          </div>
        </div>
      )}
      <ol>
        {rows.slice(leader && highlight ? 1 : 0, 10).map((r, i) => (
          <li key={r.memberId} className="flex items-center gap-3 border-b border-ink/5 px-5 py-3 last:border-0">
            <span className="w-5 text-right font-display text-sm font-bold text-ink/30">{i + (leader && highlight ? 2 : 1)}</span>
            {r.team && <TeamBadge name={r.team.name} shortName={r.team.short_name} logoUrl={r.team.logo_url} color={r.team.primary_color} size="xs" />}
            <PlayerName r={r} className="min-w-0 flex-1 truncate text-sm font-semibold" />
            <span className="font-display text-lg font-extrabold tabular-nums">
              {render ? render(r) : <>{value(r)}<span className="ml-0.5 text-xs text-ink/30">{unit}</span></>}
            </span>
          </li>
        ))}
        {rows.length === 0 && <li className="px-5 py-6 text-sm text-ink/40">Nothing yet.</li>}
      </ol>
    </section>
  )
}

function PlayerName({ r, className }: { r: PlayerStatRow; className?: string }) {
  const label = (
    <>
      {r.jersey != null && <span className="mr-1.5 opacity-50">#{r.jersey}</span>}
      {r.name}
    </>
  )
  return r.profileId ? (
    <Link href={`/profile/${r.profileId}`} className={`${className} hover:underline`}>{label}</Link>
  ) : (
    <div className={className}>{label}</div>
  )
}
