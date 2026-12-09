import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, MapPin } from 'lucide-react'
import { z } from 'zod'
import { matchWinner } from '@/lib/sports/standings'
import { EVENT_LABELS, type EventRow, type MatchRow } from '@/lib/sports/types'
import { deleteMatchEvent } from '@/features/matches/actions'
import { LiveRefresher, ScorekeeperPanel } from '@/features/matches/components'
import { StatusChip, TrustBadge } from '@/features/matches/match-card'
import { getActivePlayers, getMatch, getMatchEvents, getMatchPermission } from '@/features/matches/queries'
import { confirmFriendly, resubmitFriendly } from '@/features/notifications/actions'
import { DisputeForm } from '@/features/notifications/components'
import { getMyManagedTeams } from '@/features/teams/queries'
import { getMe } from '@/lib/auth/viewer'
import { ActionButton, LocalTime } from '@/ui/client'
import { cx } from '@/ui/cx'
import { TeamBadge } from '@/ui/team-badge'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) return { title: 'Match' }
  const m = await getMatch(id)
  if (!m) return { title: 'Match' }
  const score = m.status === 'live' || m.status === 'finished' ? ` ${m.home_score}–${m.away_score} ` : ' vs '
  return { title: `${m.home.name}${score}${m.away.name}` }
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const match = await getMatch(id)
  if (!match) notFound()
  const [events, permission] = await Promise.all([getMatchEvents(id), getMatchPermission(match)])
  const [homePlayers, awayPlayers] = permission
    ? await Promise.all([getActivePlayers(match.home.id), getActivePlayers(match.away.id)])
    : [[], []]

  const winner = matchWinner(match)
  const showScore = match.status === 'live' || match.status === 'finished'
  const backHref = match.edition ? `/tournaments/${match.edition.slug}` : '/tournaments'
  const friendly = match.kind === 'friendly' && match.logged_by_team ? await friendlyRole(match) : null

  return (
    <div>
      {match.status !== 'finished' && match.status !== 'cancelled' && <LiveRefresher matchId={match.id} />}
      <section className="relative overflow-hidden bg-ink text-white">
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 opacity-45"
          style={{ background: `linear-gradient(90deg, ${match.home.primary_color}, transparent)` }}
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-45"
          style={{ background: `linear-gradient(270deg, ${match.away.primary_color}, transparent)` }}
        />
        <div className="relative mx-auto max-w-4xl px-4 pb-10 pt-6 sm:px-6">
          <div className="mb-6 flex items-center justify-between gap-3 text-sm">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1 font-semibold text-white/85 hover:text-white"
            >
              <ChevronLeft className="size-4" aria-hidden />
              {match.edition
                ? `${match.edition.competition.name} ${match.edition.season_label}`
                : match.kind === 'friendly'
                  ? 'Friendly'
                  : 'Tournaments'}
            </Link>
            {match.round_label && (
              <span className="font-display font-bold uppercase tracking-widest text-white/80">
                {match.round_label}
              </span>
            )}
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8">
            <Side team={match.home} faded={winner === 'away'} />
            <div className="text-center">
              {showScore ? (
                <p
                  className="flex items-center gap-2 font-display text-6xl font-extrabold italic tabular-nums leading-none sm:text-8xl"
                  aria-label={`Score ${match.home_score} to ${match.away_score}`}
                >
                  <span className={cx(winner === 'away' && 'text-white/45')}>{match.home_score}</span>
                  <span className="text-white/35" aria-hidden>
                    –
                  </span>
                  <span className={cx(winner === 'home' && 'text-white/45')}>{match.away_score}</span>
                </p>
              ) : (
                <p className="font-display text-4xl font-extrabold italic text-volt sm:text-6xl">
                  {match.kickoff_at ? (
                    <LocalTime iso={match.kickoff_at} mode="time" timeZone={match.timezone} />
                  ) : (
                    'VS'
                  )}
                </p>
              )}
              {match.home_pens != null && match.away_pens != null && (
                <p className="mt-1 text-sm font-semibold text-white/80">
                  Pens {match.home_pens}–{match.away_pens}
                </p>
              )}
              <div className="mt-3 flex justify-center">
                {match.status === 'scheduled' ? (
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white/85">
                    <LocalTime iso={match.kickoff_at} mode="day" timeZone={match.timezone} />
                  </span>
                ) : match.status === 'finished' ? (
                  <span className="rounded-full bg-volt px-3 py-1 text-xs font-bold uppercase tracking-wider text-ink">
                    Full time
                  </span>
                ) : null}
                {match.status === 'finished' ? (
                  <span className="ml-2">
                    <TrustBadge trust={match.trust} />
                  </span>
                ) : (
                  <StatusChip status={match.status} />
                )}
              </div>
            </div>
            <Side team={match.away} faded={winner === 'home'} />
          </div>
          {match.status === 'finished' && (
            <p className="mt-6 flex justify-center">
              <Link
                href={`/share/match/${match.id}`}
                className="rounded-full bg-volt px-5 py-2.5 font-display font-bold uppercase text-ink"
              >
                Create share card
              </Link>
            </p>
          )}
          {match.venue && (
            <p className="mt-6 flex items-center justify-center gap-1.5 text-sm text-white/75">
              <MapPin className="size-4" aria-hidden /> {match.venue}
            </p>
          )}
        </div>
      </section>

      <div className="mx-auto grid max-w-4xl gap-8 px-4 py-8 sm:px-6">
        {friendly && <FriendlyPanel match={match} {...friendly} />}
        {permission && (
          <ScorekeeperPanel
            match={match}
            homePlayers={homePlayers}
            awayPlayers={awayPlayers}
            canDelete={permission === 'organizer'}
            canLock={permission === 'organizer'}
            friendly={match.kind !== 'competition'}
            unknownGoals={{
              home: events.filter((e) => isUnknownGoal(e) && e.team_id === match.home.id).length,
              away: events.filter((e) => isUnknownGoal(e) && e.team_id === match.away.id).length,
            }}
            backHref={backHref}
          />
        )}
        <Timeline match={match} events={events} canEdit={!!permission} />
      </div>
    </div>
  )
}

const isUnknownGoal = (e: EventRow) => e.type === 'goal' && !e.scorer && !e.assist

function Side({ team, faded }: { team: MatchRow['home']; faded: boolean }) {
  return (
    <Link
      href={`/teams/${team.slug}`}
      className={cx('flex flex-col items-center gap-3 text-center hover:opacity-90', faded && 'opacity-60')}
    >
      <TeamBadge name={team.name} shortName={team.short_name} color={team.primary_color} size="xl" />
      <span className="font-display text-lg font-extrabold uppercase leading-tight sm:text-2xl">
        {team.name}
      </span>
    </Link>
  )
}

function EventIcon({ type }: { type: EventRow['type'] }) {
  if (type === 'yellow_card')
    return (
      <span className="inline-block h-4 w-3 rounded-sm bg-yellow-400" role="img" aria-label="Yellow card" />
    )
  if (type === 'red_card')
    return <span className="inline-block h-4 w-3 rounded-sm bg-live" role="img" aria-label="Red card" />
  if (type === 'penalty_miss')
    return (
      <span role="img" aria-label="Missed penalty">
        ❌
      </span>
    )
  return (
    <span role="img" aria-label={EVENT_LABELS[type]}>
      ⚽
    </span>
  )
}

function Timeline({ match, events, canEdit }: { match: MatchRow; events: EventRow[]; canEdit: boolean }) {
  return (
    <section className="rounded-3xl bg-white p-5 ring-1 ring-ink/5 sm:p-6">
      <h2 className="mb-4 font-display text-2xl font-extrabold uppercase">Match events</h2>
      {events.length === 0 ? (
        <p className="py-4 text-center text-sm text-ink/65">
          {match.status === 'scheduled' ? 'Kick-off hasn’t happened yet.' : 'No goals or cards logged.'}
        </p>
      ) : (
        <ol className="relative flex flex-col gap-1">
          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink/10" aria-hidden />
          {events.map((e) => {
            const isHome = e.team_id === match.home.id
            const detail = (
              <div className={cx('flex min-w-0 flex-col', isHome ? 'items-end text-right' : 'items-start')}>
                <span className="truncate font-semibold">
                  {e.scorer?.display_name ?? 'Unknown player'}
                  {e.type === 'own_goal' && <span className="ml-1 text-xs font-bold text-live">(OG)</span>}
                  {e.type === 'penalty_goal' && (
                    <span className="ml-1 text-xs font-bold text-ink/65">(P)</span>
                  )}
                </span>
                {e.assist && (
                  <span className="truncate text-xs text-ink/65">assist {e.assist.display_name}</span>
                )}
              </div>
            )
            return (
              <li key={e.id} className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2">
                <span className="sr-only">
                  {e.minute != null ? `${e.minute}′ ` : ''}
                  {EVENT_LABELS[e.type]}, {isHome ? match.home.name : match.away.name}:
                </span>
                <div className="flex items-center justify-end gap-2">
                  {isHome && (
                    <>
                      {detail}
                      <EventIcon type={e.type} />
                    </>
                  )}
                </div>
                <span
                  className="relative z-10 grid h-7 min-w-11 place-items-center rounded-full bg-ink px-2 font-display text-sm font-bold text-white tabular-nums"
                  aria-hidden
                >
                  {e.minute != null ? `${e.minute}′` : '–'}
                </span>
                <div className="flex items-center gap-2">
                  {!isHome && (
                    <>
                      <EventIcon type={e.type} />
                      {detail}
                    </>
                  )}
                  {canEdit && (
                    <span className="ml-auto">
                      <ActionButton
                        action={deleteMatchEvent.bind(null, e.id, match.id)}
                        confirm={`Remove this ${EVENT_LABELS[e.type].toLowerCase()}?`}
                        ariaLabel={`Remove ${EVENT_LABELS[e.type].toLowerCase()}${e.scorer ? ` by ${e.scorer.display_name}` : ''}`}
                        className="rounded-full px-2 py-1 text-xs text-ink/65 hover:bg-live/10 hover:text-live"
                      >
                        ✕
                      </ActionButton>
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

type FriendlyMatch = NonNullable<Awaited<ReturnType<typeof getMatch>>>

async function friendlyRole(match: FriendlyMatch) {
  const me = await getMe()
  const opp = match.logged_by_team === match.home.id ? match.away : match.home
  if (!me) return { opponent: opp.name, isLogger: false, canAnswer: false }
  const isLogger = match.created_by === me.id
  const canAnswer = !isLogger && (await getMyManagedTeams()).some((t) => t.id === opp.id)
  return { opponent: opp.name, isLogger, canAnswer }
}

function FriendlyPanel({
  match,
  opponent,
  isLogger,
  canAnswer,
}: {
  match: FriendlyMatch
  opponent: string
  isLogger: boolean
  canAnswer: boolean
}) {
  if (match.trust === 'pending' && canAnswer)
    return (
      <section aria-label="Confirm result" className="flex flex-col gap-4 rounded-3xl bg-volt p-5">
        <p className="font-semibold">
          The other team logged this result. Is {match.home_score}–{match.away_score} right?
        </p>
        <div className="flex flex-wrap items-start gap-4">
          <ActionButton
            action={confirmFriendly.bind(null, match.id)}
            className="rounded-full bg-ink px-5 py-2 text-sm font-bold text-white"
          >
            Confirm result
          </ActionButton>
          <div className="min-w-64 flex-1 rounded-2xl bg-white p-3">
            <DisputeForm matchId={match.id} />
          </div>
        </div>
      </section>
    )
  if (match.trust === 'pending' && isLogger)
    return (
      <p className="rounded-3xl bg-white p-5 text-sm ring-1 ring-ink/5">
        Waiting for <b>{opponent}</b> to confirm. If they aren’t on The Scout yet, it stays <b>Pending</b>.
      </p>
    )
  if (match.trust === 'disputed')
    return (
      <section aria-label="Disputed result" className="flex flex-col gap-3 rounded-3xl bg-live/10 p-5">
        <p className="text-sm">
          <b>{opponent}</b> disputed this result: “{match.dispute_reason}”
        </p>
        {isLogger && (
          <>
            <p className="text-sm text-ink/75">
              Fix the score with the scorekeeper tools below, then send it again.
            </p>
            <ActionButton
              action={resubmitFriendly.bind(null, match.id)}
              className="self-start rounded-full bg-ink px-5 py-2 text-sm font-bold text-white"
            >
              Resubmit for confirmation
            </ActionButton>
          </>
        )}
      </section>
    )
  return null
}
