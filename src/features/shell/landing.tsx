import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import type { EventRow, MatchRow, TeamLite } from '@/lib/sports/types'
import { LiveRefresher } from '@/features/matches/components'
import { MATCH_SELECT, MatchCard } from '@/features/matches/match-card'
import { getMatchEvents } from '@/features/matches/queries'
import { scorerLines, teamScorers } from '@/features/share/scorers'
import { ButtonLink } from '@/ui/button'
import { cx } from '@/ui/cx'
import { TeamBadge } from '@/ui/team-badge'
import { isFrontPageSafe, pickFeatured } from './featured'

const AUDIENCES = [
  {
    title: 'Players',
    body: 'Your goals, assists and appearances are counted from real matches, across every team you play for.',
    href: '/discover',
    link: 'Find players',
  },
  {
    title: 'Teams',
    body: 'Build your squad and log friendlies. The other team confirms the score, so the result stands.',
    href: '/teams',
    link: 'Browse teams',
  },
  {
    title: 'Hosts',
    body: 'Generate the fixtures and score from your phone. The table and top scorers update themselves.',
    href: '/tournaments',
    link: 'See tournaments',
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
      <section className="bg-ink text-white">
        <div
          className={cx(
            'mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 sm:py-20',
            featured && 'lg:grid-cols-[1fr_27rem] lg:gap-14',
          )}
        >
          <div>
            <h1 className="font-display text-6xl font-extrabold uppercase italic leading-[0.88] tracking-tight sm:text-8xl">
              Every match. <br />
              <span className="text-volt">Every player.</span>
            </h1>
            <p className="mt-6 max-w-md text-lg text-white/75">
              Run your tournament, score matches live from the touchline, and keep every goal on your profile.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/sign-up" variant="volt" size="lg">
                Create your account
              </ButtonLink>
              <ButtonLink href="/log-in" variant="outlineLight" size="lg">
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
            <h2 className="mb-5 font-display text-3xl font-extrabold uppercase tracking-tight">
              Latest results
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.map((m) => (
                <MatchCard key={m.id} match={m} showCompetition />
              ))}
            </div>
          </section>
        )}

        <section aria-label="Who it’s for" className="grid gap-8 md:grid-cols-3 md:gap-10">
          {AUDIENCES.map((a) => (
            <div key={a.title} className="border-t-4 border-ink pt-4">
              <h2 className="font-display text-3xl font-extrabold uppercase italic leading-none">
                {a.title}
              </h2>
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

        <section className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-volt p-6 sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="font-display text-4xl font-extrabold uppercase italic leading-none sm:text-5xl">
              Running a tournament?
            </h2>
            <p className="mt-3 max-w-md text-ink/80">
              Set it up, send teams the invite link, and you’re ready for kick-off.
            </p>
          </div>
          <ButtonLink href="/sign-up?next=/tournaments/new" size="lg" className="shrink-0">
            Host a tournament
          </ButtonLink>
        </section>
      </div>
    </>
  )
}

/** A real match as a stadium scoreboard; the whole board opens the match. */
function Scoreboard({ match, events }: { match: MatchRow; events: EventRow[] }) {
  const live = match.status === 'live'
  // A shootout always has a winner: equal numbers mean there wasn't one.
  const shootout = match.home_pens !== match.away_pens
  const known = events.filter((e) => e.scorer && isFrontPageSafe(e.scorer.display_name))
  const title = match.edition ? `${match.edition.competition.name} ${match.edition.season_label}` : 'Friendly'
  return (
    <Link
      href={`/matches/${match.id}`}
      className="block min-w-0 overflow-hidden rounded-2xl bg-ink-2 ring-1 ring-white/15 transition-shadow hover:ring-white/40 focus-visible:outline-volt"
    >
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
        <span className="min-w-0 truncate font-semibold text-white/85">{title}</span>
        {live ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-live px-2.5 py-1 text-xs font-bold text-white">
            <span className="live-dot bg-white" /> Live
          </span>
        ) : (
          <span className="shrink-0 font-semibold text-white/75">Full time</span>
        )}
      </div>
      <BoardRow
        team={match.home}
        score={match.home_score}
        pens={shootout ? match.home_pens : null}
        scorers={teamScorers(known, match.home.id)}
      />
      <BoardRow
        team={match.away}
        score={match.away_score}
        pens={shootout ? match.away_pens : null}
        scorers={teamScorers(known, match.away.id)}
        second
      />
      <p className="px-5 py-3.5 text-sm text-white/75">
        {live ? (
          'Scored live from the touchline'
        ) : match.trust === 'verified' ? (
          <>
            <span className="font-semibold text-volt">Verified</span> by the organiser
          </>
        ) : (
          <>
            <span className="font-semibold text-volt">Confirmed</span> by both teams
          </>
        )}
      </p>
    </Link>
  )
}

function BoardRow({
  team,
  score,
  pens,
  scorers,
  second = false,
}: {
  team: TeamLite
  score: number
  pens: number | null
  scorers: string[]
  second?: boolean
}) {
  return (
    <div className="flex items-center gap-4 border-t border-white/10 px-5 py-4">
      <TeamBadge
        name={team.name}
        shortName={team.short_name}
        color={team.primary_color}
        logoPath={team.logo_path}
      />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 break-words font-display text-2xl font-extrabold uppercase leading-none">
          {team.name}
        </p>
        {scorers.length > 0 && (
          <p className="mt-1.5 text-sm leading-snug text-white/75">{scorerLines(scorers, 3).join(', ')}</p>
        )}
        {pens != null && <p className="mt-1 text-sm text-white/75">{pens} on penalties</p>}
      </div>
      {/* Keyed by the score, so a goal in a live match flips only that plate. */}
      <span
        key={score}
        className="plate-flip relative grid h-20 min-w-16 shrink-0 place-items-center rounded-lg bg-ink px-3 font-display text-6xl font-extrabold tabular-nums leading-none text-white ring-1 ring-white/10"
        style={{ animationDelay: second ? '0.4s' : '0.2s' }}
      >
        {score}
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-ink-2" />
      </span>
    </div>
  )
}
