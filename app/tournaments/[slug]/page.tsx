import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CalendarPlus } from 'lucide-react'
import { getTournamentBySlug, getTournamentMatches, getViewer } from '@/lib/sports/queries'
import type { Match } from '@/lib/sports/types'
import MatchCard, { EmptyState } from '@/app/components/sports/MatchCard'

function byRound(list: Match[]) {
  const map = new Map<string, Match[]>()
  for (const m of list) {
    const key = m.round ?? 'Matches'
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(m)
  }
  return [...map.entries()]
}

export default async function TournamentMatchesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const t = await getTournamentBySlug(slug)
  if (!t) notFound()
  const [matches, user] = await Promise.all([getTournamentMatches(t.id), getViewer()])

  const live = matches.filter((m) => m.status === 'live')
  const upcoming = matches.filter((m) => m.status === 'scheduled' || m.status === 'postponed')
  const results = matches.filter((m) => m.status === 'finished').reverse()

  if (matches.length === 0) {
    return (
      <EmptyState icon={<CalendarPlus className="size-7" />} title="No fixtures yet" hint="Fixtures will appear here once the host schedules them.">
        {user?.id === t.host_id && <Link href={`/tournaments/${t.slug}/manage`} className="btn-primary">Add teams & fixtures</Link>}
      </EmptyState>
    )
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-10">
        {live.length > 0 && (
          <section>
            <h2 className="section-title"><span className="live-dot" /> Live</h2>
            <div className="grid gap-3 sm:grid-cols-2">{live.map((m) => <MatchCard key={m.id} match={m} />)}</div>
          </section>
        )}
        {upcoming.length > 0 && (
          <section>
            <h2 className="section-title">Fixtures</h2>
            <div className="flex flex-col gap-6">
              {byRound(upcoming).map(([round, list]) => (
                <div key={round}>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-ink/40">{round}</h3>
                  <div className="grid gap-3 sm:grid-cols-2">{list.map((m) => <MatchCard key={m.id} match={m} />)}</div>
                </div>
              ))}
            </div>
          </section>
        )}
        {results.length > 0 && (
          <section>
            <h2 className="section-title">Results</h2>
            <div className="flex flex-col gap-6">
              {byRound(results).map(([round, list]) => (
                <div key={round}>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-ink/40">{round}</h3>
                  <div className="grid gap-3 sm:grid-cols-2">{list.map((m) => <MatchCard key={m.id} match={m} />)}</div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        {t.description && (
          <div className="card p-5">
            <h2 className="mb-2 font-display text-lg font-extrabold uppercase">About</h2>
            <p className="whitespace-pre-line text-sm text-ink/70">{t.description}</p>
          </div>
        )}
        <div className="card grid grid-cols-3 divide-x divide-ink/5 p-2 text-center">
          <Stat label="Played" value={results.length} />
          <Stat label="To play" value={upcoming.length + live.length} />
          <Stat label="Goals" value={results.reduce((s, m) => s + m.home_score + m.away_score, 0)} />
        </div>
      </aside>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="py-3">
      <div className="font-display text-3xl font-extrabold tabular-nums">{value}</div>
      <div className="text-[10px] font-bold uppercase tracking-widest text-ink/40">{label}</div>
    </div>
  )
}
