import { notFound } from 'next/navigation'
import { Goal } from 'lucide-react'
import { computePlayerStats, type PlayerStatRow } from '@/lib/sports/standings'
import type { TeamLite } from '@/lib/sports/types'
import { getEditionBySlug, getEditionEvents, getEntries } from '@/features/competitions/queries'
import { EmptyState } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'

export default async function StatsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const e = await getEditionBySlug(slug)
  if (!e) notFound()
  const [events, entries] = await Promise.all([getEditionEvents(e.id), getEntries(e.id)])
  const teams = new Map(entries.map((x) => [x.team.id, x.team]))
  const stats = computePlayerStats(events)
  if (!stats.length)
    return (
      <EmptyState
        icon={<Goal className="size-6" />}
        title="No stats yet"
        hint="Top scorers, assists and cards appear as matches are logged."
      />
    )

  const scorers = stats.filter((s) => s.goals > 0).sort((a, b) => b.goals - a.goals || b.assists - a.assists)
  const assists = stats
    .filter((s) => s.assists > 0)
    .sort((a, b) => b.assists - a.assists || b.goals - a.goals)
  const cards = stats.filter((s) => s.yellow + s.red > 0).sort((a, b) => b.red - a.red || b.yellow - a.yellow)

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <Board title="Top scorers" rows={scorers} value={(r) => r.goals} unit="goals" teams={teams} highlight />
      <Board title="Assists" rows={assists} value={(r) => r.assists} unit="assists" teams={teams} highlight />
      <Board
        title="Discipline"
        rows={cards}
        value={(r) => r.yellow + r.red}
        unit="cards"
        teams={teams}
        detail={(r) => `${r.yellow}Y ${r.red}R`}
      />
    </div>
  )
}

function Board({
  title,
  rows,
  value,
  unit,
  teams,
  highlight,
  detail,
}: {
  title: string
  rows: PlayerStatRow[]
  value: (r: PlayerStatRow) => number
  unit: string
  teams: Map<string, TeamLite>
  highlight?: boolean
  detail?: (r: PlayerStatRow) => string
}) {
  const [leader, ...rest] = rows
  const listed = highlight ? rest : rows
  return (
    <section className="overflow-hidden rounded-3xl bg-white ring-1 ring-ink/5">
      <h2 className="border-b border-ink/5 px-5 py-4 font-display text-xl font-extrabold uppercase">
        {title}
      </h2>
      {highlight && leader && (
        <div className="flex items-center gap-4 bg-ink px-5 py-5 text-white">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-volt">Leader</p>
            <Name r={leader} className="block truncate text-lg font-bold" />
            <p className="text-xs uppercase tracking-wider text-white/75">{teams.get(leader.teamId)?.name}</p>
          </div>
          <div className="shrink-0 text-right" aria-label={`${value(leader)} ${unit}`}>
            <span className="block font-display text-6xl font-extrabold italic leading-none text-volt tabular-nums">
              {value(leader)}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest text-white/75">{unit}</span>
          </div>
        </div>
      )}
      {listed.length > 0 && (
        <div
          aria-hidden
          className="flex items-center justify-between border-b border-ink/5 px-5 py-2 text-[10px] font-bold uppercase tracking-widest text-ink/65"
        >
          <span>Player</span>
          <span>{unit}</span>
        </div>
      )}
      <ol>
        {listed.slice(0, 10).map((r, i) => {
          const team = teams.get(r.teamId)
          return (
            <li
              key={r.membershipId}
              className="flex items-center gap-3 border-b border-ink/5 px-5 py-3 last:border-0"
            >
              <span className="w-5 text-right font-display text-sm font-bold text-ink/65">
                {i + (highlight ? 2 : 1)}
              </span>
              {team && (
                <TeamBadge
                  name={team.name}
                  shortName={team.short_name}
                  color={team.primary_color}
                  logoPath={team.logo_path}
                  size="xs"
                />
              )}
              <Name r={r} className="min-w-0 flex-1 truncate text-sm font-semibold" />
              <span
                className="font-display text-lg font-extrabold tabular-nums"
                aria-label={`${value(r)} ${unit}`}
              >
                {detail ? detail(r) : value(r)}
              </span>
            </li>
          )
        })}
        {rows.length === 0 && <li className="px-5 py-6 text-sm text-ink/65">Nothing yet.</li>}
      </ol>
    </section>
  )
}

function Name({ r, className }: { r: PlayerStatRow; className?: string }) {
  const label = (
    <>
      {r.jersey != null && <span className="mr-1.5 opacity-70">#{r.jersey}</span>}
      {r.name}
    </>
  )
  return <span className={className}>{label}</span>
}
