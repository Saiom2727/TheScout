import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import type { EventRow, MatchRow } from '@/lib/sports/types'
import { LiveRefresher } from '@/features/matches/components'
import { MATCH_SELECT, MatchCard } from '@/features/matches/match-card'
import { getMatchEvents } from '@/features/matches/queries'
import { MatchPanel } from '@/features/matches/score-fabric'
import { scorerLines, teamScorers } from '@/features/share/scorers'
import { ButtonLink } from '@/ui/button'
import { cx } from '@/ui/cx'
import { isFrontPageSafe, pickFeatured } from './featured'

const AUDIENCES = [
  {
    title: 'Your record',
    body: 'Every goal, assist and trophy, from every team you play for. Saved for life.',
    href: '/sign-up',
    link: 'Start your record',
  },
  {
    title: 'Get found',
    body: 'Verified stats, not big talk. Let captains and coaches see what you’ve really done.',
    href: '/discover',
    link: 'Find players',
  },
  {
    title: 'Your teams',
    body: 'Run your squad, log friendlies, host tournaments. Every result lands on your record.',
    href: '/sign-up?next=/tournaments/new',
    link: 'Host a tournament',
  },
]

const matchIsSafe = (m: MatchRow) =>
  isFrontPageSafe(
    m.home.name,
    m.home.short_name,
    m.away.name,
    m.away.short_name,
    m.edition?.competition.name,
    m.edition?.season_label,
    m.round_label,
  )

/** Public matches for the landing page: one for the scoreboard, up to three more below. */
async function getLandingMatches() {
  const supabase = await createClient()
  const [{ data: live }, { data: results }] = await Promise.all([
    supabase
      .from('matches')
      .select(MATCH_SELECT)
      .eq('status', 'live')
      .order('kickoff_at', { ascending: false, nullsFirst: false })
      .limit(10),
    supabase
      .from('matches')
      .select(MATCH_SELECT)
      .eq('status', 'finished')
      .in('trust', ['verified', 'confirmed'])
      // A result can be entered ahead of its planned kick-off: not "latest" yet.
      .lte('kickoff_at', new Date().toISOString())
      .order('kickoff_at', { ascending: false })
      .limit(30),
  ])
  const safe = (rows: unknown) => ((rows ?? []) as MatchRow[]).filter(matchIsSafe)
  const finished = safe(results)
  const featured = pickFeatured(safe(live), finished)
  return {
    featured,
    events: featured ? await getMatchEvents(featured.id) : [],
    results: finished.filter((m) => m.id !== featured?.id).slice(0, 3),
  }
}

/** Public landing page for signed-out visitors. */
export async function Landing() {
  const { featured, events, results } = await getLandingMatches()

  return (
    <>
      {featured?.status === 'live' && <LiveRefresher matchId={featured.id} />}
      <section>
        <div
          className={cx(
            'mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 sm:py-20',
            featured && 'lg:grid-cols-[minmax(0,1fr)_30rem] lg:gap-14',
          )}
        >
          <div>
            <h1 className="font-display text-6xl font-extrabold leading-[0.88] sm:text-8xl">
              Your career. <br />
              On the record.
            </h1>
            <p className="mt-6 max-w-md text-lg text-ink/70">
              Every goal. Every game. Yours forever. Get seen.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/sign-up" variant="primary" size="lg">
                Create your account
              </ButtonLink>
              <ButtonLink href="/log-in" variant="secondary" size="lg">
                Log in
              </ButtonLink>
            </div>
          </div>
          {featured && <Scoreboard match={featured} events={events} />}
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-14 px-4 py-12 sm:px-6 sm:py-16">
        {results.length > 0 && (
          <section>
            <h2 className="mb-5 font-display text-3xl font-extrabold">Latest results</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.map((m) => (
                <MatchCard key={m.id} match={m} showCompetition />
              ))}
            </div>
          </section>
        )}

        <section aria-label="What you get" className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
          {AUDIENCES.map((a) => (
            <div key={a.title} className="border-t-2 border-ink pt-4">
              <h2 className="font-display text-3xl font-extrabold leading-none">{a.title}</h2>
              <p className="mt-3 text-ink/70">{a.body}</p>
              <Link
                href={a.href}
                className="mt-2 inline-block py-1 font-semibold underline underline-offset-4 hover:decoration-2"
              >
                {a.link}
              </Link>
            </div>
          ))}
        </section>

        <section className="flex flex-col items-start justify-between gap-6 bg-ink p-6 text-white sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="font-display text-4xl font-extrabold leading-none sm:text-5xl">
              Start your record today
            </h2>
            <p className="mt-3 max-w-md text-white/75">From your next match on, it all counts.</p>
          </div>
          <ButtonLink href="/sign-up" size="lg" variant="light" className="shrink-0">
            Create your profile
          </ButtonLink>
        </section>
      </div>
    </>
  )
}

/** A real match on the two teams' shirts; the whole board opens the match. */
function Scoreboard({ match, events }: { match: MatchRow; events: EventRow[] }) {
  const live = match.status === 'live'
  // A shootout always has a winner: equal numbers mean there wasn't one.
  const shootout = match.home_pens !== match.away_pens
  const known = events.filter((e) => e.scorer && isFrontPageSafe(e.scorer.display_name))
  const title = match.edition ? `${match.edition.competition.name} ${match.edition.season_label}` : 'Friendly'
  return (
    <Link href={`/matches/${match.id}`} className="group -mx-4 block min-w-0 sm:mx-0">
      <MatchPanel match={match} flip />
      <div className="px-4 sm:px-0">
        <div className="flex items-center justify-between gap-3 pt-3">
          <span className="min-w-0 truncate font-bold group-hover:underline">{title}</span>
          {live ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-live">
              <span className="live-dot" /> Live
            </span>
          ) : (
            <span className="shrink-0 text-sm font-semibold">Full time</span>
          )}
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-4 text-sm leading-snug text-ink/70">
          <SideNotes scorers={teamScorers(known, match.home.id)} pens={shootout ? match.home_pens : null} />
          <SideNotes
            scorers={teamScorers(known, match.away.id)}
            pens={shootout ? match.away_pens : null}
            right
          />
        </div>
        <p className="mt-2 text-sm text-ink/70">
          {live ? (
            'Scored live from the touchline'
          ) : match.trust === 'verified' ? (
            <>
              <span className="font-semibold text-ink">Verified</span> by the organiser
            </>
          ) : (
            <>
              <span className="font-semibold text-ink">Confirmed</span> by both teams
            </>
          )}
        </p>
      </div>
    </Link>
  )
}

/** One side's scorers and penalties, under its half of the board. */
function SideNotes({
  scorers,
  pens,
  right = false,
}: {
  scorers: string[]
  pens: number | null
  right?: boolean
}) {
  return (
    <div className={cx('min-w-0', right && 'text-right')}>
      {scorers.length > 0 && <p>{scorerLines(scorers, 3).join(', ')}</p>}
      {pens != null && <p>{pens} on penalties</p>}
    </div>
  )
}
