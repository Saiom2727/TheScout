import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ListOrdered } from 'lucide-react'
import { getTournamentBySlug, getTournamentMatches, getTournamentTeams } from '@/lib/sports/queries'
import { computeStandings } from '@/lib/sports/standings'
import TeamBadge from '@/app/components/sports/TeamBadge'
import { EmptyState } from '@/app/components/sports/MatchCard'

const FORM_STYLE = { W: 'bg-emerald-500 text-white', D: 'bg-ink/15 text-ink', L: 'bg-live text-white' }

export default async function TablePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const t = await getTournamentBySlug(slug)
  if (!t) notFound()
  const [teams, matches] = await Promise.all([getTournamentTeams(t.id), getTournamentMatches(t.id)])

  if (teams.length === 0) {
    return <EmptyState icon={<ListOrdered className="size-7" />} title="No teams yet" hint="The table appears once teams are registered." />
  }

  const tables = computeStandings(teams, matches, t)

  return (
    <div className="flex flex-col gap-8">
      {t.format === 'knockout' && (
        <p className="rounded-2xl bg-volt/40 px-4 py-3 text-sm font-medium">
          This is a knockout tournament, so the table is just a running record of results.
        </p>
      )}
      {tables.map(({ group, rows }) => (
        <section key={group ?? 'all'}>
          {group && <h2 className="section-title">Group {group}</h2>}
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-ink/5 text-[11px] font-bold uppercase tracking-wider text-ink/40">
                  <th className="w-10 py-3 pl-4 text-left">#</th>
                  <th className="py-3 text-left">Team</th>
                  <th className="w-10 text-center">P</th>
                  <th className="w-10 text-center">W</th>
                  <th className="w-10 text-center">D</th>
                  <th className="w-10 text-center">L</th>
                  <th className="hidden w-14 text-center sm:table-cell">GF:GA</th>
                  <th className="w-12 text-center">GD</th>
                  <th className="w-14 text-center text-ink">Pts</th>
                  <th className="hidden w-36 pr-4 text-left md:table-cell">Form</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.team.id} className="border-b border-ink/5 last:border-0 hover:bg-paper/60">
                    <td className="py-3 pl-4">
                      <span className={`grid size-6 place-items-center rounded-md font-display text-sm font-bold ${i === 0 && r.played > 0 ? 'bg-volt' : 'text-ink/50'}`}>{i + 1}</span>
                    </td>
                    <td className="py-2">
                      <Link href={`/teams/${r.team.slug}`} className="flex items-center gap-3 font-semibold hover:underline">
                        <TeamBadge name={r.team.name} shortName={r.team.short_name} logoUrl={r.team.logo_url} color={r.team.primary_color} size="sm" />
                        <span className="truncate">{r.team.name}</span>
                      </Link>
                    </td>
                    <td className="text-center tabular-nums">{r.played}</td>
                    <td className="text-center tabular-nums">{r.won}</td>
                    <td className="text-center tabular-nums">{r.drawn}</td>
                    <td className="text-center tabular-nums">{r.lost}</td>
                    <td className="hidden text-center tabular-nums text-ink/50 sm:table-cell">{r.goalsFor}:{r.goalsAgainst}</td>
                    <td className="text-center tabular-nums">{r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}</td>
                    <td className="text-center font-display text-lg font-extrabold tabular-nums">{r.points}</td>
                    <td className="hidden pr-4 md:table-cell">
                      <div className="flex gap-1">
                        {r.form.map((f, j) => (
                          <span key={j} className={`grid size-5 place-items-center rounded text-[10px] font-bold ${FORM_STYLE[f]}`}>{f}</span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <p className="text-xs text-ink/40">
        Win {t.points_win} · Draw {t.points_draw} · Loss {t.points_loss} pts. Ties broken by goal difference, then goals scored.
      </p>
    </div>
  )
}
