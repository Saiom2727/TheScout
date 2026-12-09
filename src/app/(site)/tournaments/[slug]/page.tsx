import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CalendarPlus } from 'lucide-react'
import type { MatchRow } from '@/lib/sports/types'
import {
  getEditionBySlug,
  getEditionEvents,
  getEditionMatches,
  getEntries,
  getMyStaffRole,
} from '@/features/competitions/queries'
import { AwardsSummary } from '@/features/competitions/awards'
import { tournamentAwards } from '@/lib/sports/awards'
import { MatchCard } from '@/features/matches/match-card'
import { EmptyState, SectionTitle } from '@/ui/misc'

function byRound(list: MatchRow[]) {
  const map = new Map<string, MatchRow[]>()
  for (const m of list)
    map.set(m.round_label ?? 'Matches', [...(map.get(m.round_label ?? 'Matches') ?? []), m])
  return [...map.entries()]
}

export default async function EditionMatchesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const e = await getEditionBySlug(slug)
  if (!e) notFound()
  const [matches, role] = await Promise.all([getEditionMatches(e.id), getMyStaffRole(e.id)])
  if (matches.length === 0) {
    return (
      <EmptyState
        icon={<CalendarPlus className="size-6" />}
        title="No fixtures yet"
        hint="Fixtures appear here once the organiser schedules them."
      >
        {role === 'organizer' && (
          <Link href={`/tournaments/${e.slug}/manage`} className="font-semibold underline">
            Add teams & fixtures
          </Link>
        )}
      </EmptyState>
    )
  }
  const live = matches.filter((m) => m.status === 'live')
  const upcoming = matches.filter((m) => m.status === 'scheduled' || m.status === 'postponed')
  const results = matches.filter((m) => m.status === 'finished').reverse()
  const goals = results.reduce((s, m) => s + m.home_score + m.away_score, 0)
  const summary = e.concluded_at
    ? await concludedSummary(e.id, e.champion_team_id, e.bracket_size, matches)
    : null

  return (
    <div className="flex flex-col gap-10">
      {summary && <AwardsSummary {...summary} />}
      <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
        <div className="flex flex-col gap-10">
          <RoundBlock
            title={
              <>
                <span className="live-dot" /> Live
              </>
            }
            list={live}
          />
          <RoundBlock title="Fixtures" list={upcoming} />
          <RoundBlock title="Results" list={results} />
        </div>
        <aside className="flex flex-col gap-4">
          {e.description && (
            <div className="rounded-3xl bg-white p-5 ring-1 ring-ink/5">
              <h2 className="mb-2 font-display text-lg font-extrabold uppercase">About</h2>
              <p className="whitespace-pre-line text-sm text-ink/75">{e.description}</p>
            </div>
          )}
          <dl className="grid grid-cols-3 divide-x divide-ink/5 rounded-3xl bg-white p-2 text-center ring-1 ring-ink/5">
            {[
              ['Played', results.length],
              ['To play', upcoming.length + live.length],
              ['Goals', goals],
            ].map(([k, v]) => (
              <div key={k} className="py-3">
                <dd className="font-display text-3xl font-extrabold tabular-nums">{v}</dd>
                <dt className="text-[10px] font-bold uppercase tracking-widest text-ink/65">{k}</dt>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </div>
  )
}

async function concludedSummary(
  editionId: string,
  championId: string | null,
  bracketSize: number | null,
  matches: MatchRow[],
) {
  const [entries, events] = await Promise.all([getEntries(editionId), getEditionEvents(editionId)])
  const teams = entries.map((x) => x.team)
  return {
    champion: teams.find((t) => t.id === championId) ?? null,
    awards: tournamentAwards(teams, matches, events, championId, bracketSize),
    teams: new Map(teams.map((t) => [t.id, t])),
  }
}

function RoundBlock({ title, list }: { title: React.ReactNode; list: MatchRow[] }) {
  if (!list.length) return null
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <div className="flex flex-col gap-6">
        {byRound(list).map(([round, ms]) => (
          <div key={round}>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-ink/65">{round}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {ms.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
