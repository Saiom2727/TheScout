import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ListOrdered } from 'lucide-react'
import { computeStandings } from '@/lib/sports/standings'
import { getEditionBySlug, getEditionMatches, getEntries } from '@/features/competitions/queries'
import { cx } from '@/ui/cx'
import { EmptyState, SectionTitle } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'

const FORM_STYLE = { W: 'bg-success text-white', D: 'bg-ink/15 text-ink', L: 'bg-live text-white' }
const FORM_LABEL = { W: 'Win', D: 'Draw', L: 'Loss' }

export default async function TablePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const e = await getEditionBySlug(slug)
  if (!e) notFound()
  const [entries, matches] = await Promise.all([getEntries(e.id), getEditionMatches(e.id)])
  if (!entries.length)
    return (
      <EmptyState
        icon={<ListOrdered className="size-6" />}
        title="No teams yet"
        hint="The table appears once teams are entered."
      />
    )
  const tables = computeStandings(entries, matches, e)

  return (
    <div className="flex flex-col gap-8">
      {e.format === 'knockout' && (
        <p className="rounded-2xl bg-volt/50 px-4 py-3 text-sm font-medium">
          This is a knockout competition, so the table is a running record of results.
        </p>
      )}
      {tables.map(({ group, rows }) => (
        <section key={group ?? 'all'}>
          {group && <SectionTitle>Group {group}</SectionTitle>}
          <div className="overflow-x-auto rounded-3xl bg-white ring-1 ring-ink/5">
            <table className="w-full text-sm sm:min-w-[560px]">
              <caption className="sr-only">{group ? `Group ${group} table` : 'League table'}</caption>
              <thead>
                <tr className="border-b border-ink/5 text-[11px] font-bold uppercase tracking-wider text-ink/65">
                  <th scope="col" className="w-10 py-3 pl-4 text-left">
                    #
                  </th>
                  <th scope="col" className="py-3 text-left">
                    Team
                  </th>
                  <th scope="col" className="w-10 text-center">
                    <abbr title="Played">P</abbr>
                  </th>
                  <th scope="col" className="hidden w-10 text-center sm:table-cell">
                    <abbr title="Won">W</abbr>
                  </th>
                  <th scope="col" className="hidden w-10 text-center sm:table-cell">
                    <abbr title="Drawn">D</abbr>
                  </th>
                  <th scope="col" className="hidden w-10 text-center sm:table-cell">
                    <abbr title="Lost">L</abbr>
                  </th>
                  <th scope="col" className="hidden w-16 text-center sm:table-cell">
                    <abbr title="Goals for and against">GF:GA</abbr>
                  </th>
                  <th scope="col" className="w-12 text-center">
                    <abbr title="Goal difference">GD</abbr>
                  </th>
                  <th scope="col" className="w-14 pr-2 text-center text-ink sm:pr-0">
                    <abbr title="Points">Pts</abbr>
                  </th>
                  <th scope="col" className="hidden w-36 pr-4 text-left md:table-cell">
                    Form
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.team.id} className="border-b border-ink/5 last:border-0">
                    <td className="py-3 pl-4">
                      <span
                        className={cx(
                          'grid size-6 place-items-center rounded-md font-display text-sm font-bold',
                          i === 0 && r.played > 0 ? 'bg-volt' : 'text-ink/65',
                        )}
                      >
                        {i + 1}
                      </span>
                    </td>
                    <td className="py-2">
                      <Link
                        href={`/teams/${r.team.slug}`}
                        className="flex items-center gap-3 font-semibold hover:underline"
                      >
                        <TeamBadge
                          name={r.team.name}
                          shortName={r.team.short_name}
                          color={r.team.primary_color}
                          logoPath={r.team.logo_path}
                          size="sm"
                        />
                        <span className="truncate">{r.team.name}</span>
                      </Link>
                    </td>
                    <td className="text-center tabular-nums">{r.played}</td>
                    <td className="hidden text-center tabular-nums sm:table-cell">{r.won}</td>
                    <td className="hidden text-center tabular-nums sm:table-cell">{r.drawn}</td>
                    <td className="hidden text-center tabular-nums sm:table-cell">{r.lost}</td>
                    <td className="hidden text-center tabular-nums text-ink/70 sm:table-cell">
                      {r.goalsFor}:{r.goalsAgainst}
                    </td>
                    <td className="text-center tabular-nums">
                      {r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}
                    </td>
                    <td className="pr-2 text-center font-display text-lg font-extrabold tabular-nums sm:pr-0">
                      {r.points}
                    </td>
                    <td className="hidden pr-4 md:table-cell">
                      <div className="flex gap-1">
                        {r.form.map((f, j) => (
                          <span
                            key={j}
                            title={FORM_LABEL[f]}
                            className={cx(
                              'grid size-5 place-items-center rounded text-[10px] font-bold',
                              FORM_STYLE[f],
                            )}
                          >
                            {f}
                          </span>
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
      <p className="text-xs text-ink/65">
        Win {e.points_win} · Draw {e.points_draw} · Loss {e.points_loss}. Ties broken by goal difference, then
        goals scored.
      </p>
    </div>
  )
}
