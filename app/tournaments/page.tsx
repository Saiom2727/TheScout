import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus, Trophy } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { getViewer, MATCH_SELECT } from '@/lib/sports/queries'
import { tournamentPhase } from '@/lib/sports/format'
import type { Match, Tournament } from '@/lib/sports/types'
import TournamentCard from '../components/sports/TournamentCard'
import MatchCard, { EmptyState } from '../components/sports/MatchCard'

export const metadata: Metadata = { title: 'Tournaments' }

type Row = Tournament & { tournament_teams: { count: number }[] }

export default async function TournamentsPage() {
  const supabase = await createClient()
  const user = await getViewer()

  const [{ data: tData, error }, { data: liveData }] = await Promise.all([
    supabase
      .from('tournaments')
      .select('*, tournament_teams(count)')
      .order('start_date', { ascending: false, nullsFirst: true })
      .limit(60),
    supabase.from('matches').select(MATCH_SELECT).eq('status', 'live').limit(6),
  ])

  const tournaments = (tData ?? []) as Row[]
  const live = (liveData ?? []) as unknown as Match[]
  const mine = user ? tournaments.filter((t) => t.host_id === user.id) : []
  const byPhase = {
    live: tournaments.filter((t) => tournamentPhase(t) === 'live'),
    upcoming: tournaments.filter((t) => tournamentPhase(t) === 'upcoming'),
    completed: tournaments.filter((t) => tournamentPhase(t) === 'completed'),
  }

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-ink text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-volt/20 blur-3xl" />
        <div className="relative mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 sm:py-16 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mb-3 font-display text-sm font-bold uppercase tracking-[0.3em] text-volt">Tournaments</p>
            <h1 className="max-w-xl font-display text-5xl font-extrabold uppercase italic leading-[0.9] tracking-tight sm:text-7xl">
              Every match. <br />
              <span className="text-volt">Every goal.</span>
            </h1>
            <p className="mt-4 max-w-md text-white/60">
              Host your tournament, register the teams, and log results live. Fixtures, tables and top scorers update themselves.
            </p>
          </div>
          <Link href="/tournaments/new" className="btn-volt self-start md:self-auto">
            <Plus className="size-5" /> Host a tournament
          </Link>
        </div>
      </section>

      <div className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-10 sm:px-6">
        {error && (
          <p className="rounded-2xl bg-live/10 p-4 text-sm font-semibold text-live">
            Couldn’t load tournaments: {error.message}. If the tables don’t exist yet, run
            <code className="mx-1 break-all rounded bg-white px-1">supabase/migrations/20261126000000_teams_tournaments.sql</code>
            in the Supabase SQL editor.
          </p>
        )}

        {live.length > 0 && (
          <section>
            <h2 className="section-title"><span className="live-dot" /> Live now</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {live.map((m) => <MatchCard key={m.id} match={m} showTournament />)}
            </div>
          </section>
        )}

        {mine.length > 0 && (
          <Section title="You’re hosting" list={mine} />
        )}
        {byPhase.live.length > 0 && <Section title="Happening now" list={byPhase.live} />}
        {byPhase.upcoming.length > 0 && <Section title="Upcoming" list={byPhase.upcoming} />}
        {byPhase.completed.length > 0 && <Section title="Completed" list={byPhase.completed} />}

        {!error && tournaments.length === 0 && (
          <EmptyState icon={<Trophy className="size-7" />} title="No tournaments yet" hint="Be the first to host one. It takes about a minute.">
            <Link href="/tournaments/new" className="btn-primary">Host a tournament</Link>
          </EmptyState>
        )}
      </div>
    </div>
  )
}

function Section({ title, list }: { title: string; list: Row[] }) {
  return (
    <section>
      <h2 className="section-title">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((t) => (
          <TournamentCard key={t.id} t={t} teamCount={t.tournament_teams?.[0]?.count ?? 0} />
        ))}
      </div>
    </section>
  )
}
