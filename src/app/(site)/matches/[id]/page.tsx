import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BellRing, ChevronLeft, MapPin } from 'lucide-react'
import { z } from 'zod'
import { matchWinner } from '@/lib/sports/standings'
import { EVENT_LABELS, isPlayed, type EventRow, type MatchRow } from '@/lib/sports/types'
import { deleteMatch, deleteMatchEvent } from '@/features/matches/actions'
import { LiveRefresher, ScorekeeperPanel, UnknownPlayerPicker } from '@/features/matches/components'
import { StatusChip, TrustBadge } from '@/features/matches/match-card'
import { MatchPhotos } from '@/features/matches/match-photos'
import {
  getActivePlayers,
  getMatch,
  getMatchEvents,
  getMatchPermission,
  getMatchPhotoRights,
  getMatchPhotos,
} from '@/features/matches/queries'
import { confirmFriendly, remindFriendly, resubmitFriendly } from '@/features/notifications/actions'
import { DisputeForm } from '@/features/notifications/components'
import { getMyManagedTeams } from '@/features/teams/queries'
import { getMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import { ActionButton, LocalTime } from '@/ui/client'
import { cx } from '@/ui/cx'
import { TeamBadge } from '@/ui/team-badge'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) return { title: 'Match' }
  const m = await getMatch(id)
  if (!m) return { title: 'Match' }
  const score = isPlayed(m.status) ? ` ${m.home_score}–${m.away_score} ` : ' vs '
  return { title: `${m.home.name}${score}${m.away.name}` }
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const match = await getMatch(id)
  if (!match) notFound()
  type Players = Awaited<ReturnType<typeof getActivePlayers>>
  const playersIfAllowed = async (allowed: Promise<unknown>): Promise<[Players, Players]> =>
    (await allowed)
      ? Promise.all([getActivePlayers(match.home.id), getActivePlayers(match.away.id)])
      : [[], []]
  const permissionP = getMatchPermission(match)
  // Events and the shoot-out go public at kick-off. Before that (or once
  // postponed/cancelled) only the match's scorers see any, e.g. to clean up a
  // goal logged by mistake.
  const played = isPlayed(match.status)
  const [events, permission, [homePlayers, awayPlayers], friendly, photos, photoRights] = await Promise.all([
    played ? getMatchEvents(id) : permissionP.then((p) => (p ? getMatchEvents(id) : [])),
    permissionP,
    playersIfAllowed(permissionP),
    match.kind === 'friendly' && match.logged_by_team ? friendlyRole(match) : null,
    getMatchPhotos(id),
    getMatchPhotoRights(id),
  ])

  const winner = matchWinner(match)
  const showScore = played
  const backHref = match.edition ? `/tournaments/${match.edition.slug}` : '/tournaments'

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
          {/* Two rows (badges + score, then names + status) in equal side columns,
              so badges line up whatever the name lengths and the score sits dead centre. */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3 sm:gap-x-8">
            <SideBadge team={match.home} faded={winner === 'away'} />
            <div className="text-center">
              {showScore ? (
                <p
                  className="flex items-center justify-center gap-2 font-display text-6xl font-extrabold italic tabular-nums leading-none sm:text-8xl"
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
              {showScore && match.home_pens != null && match.away_pens != null && (
                <p className="mt-1 text-sm font-semibold text-white/80">
                  Pens {match.home_pens}–{match.away_pens}
                </p>
              )}
            </div>
            <SideBadge team={match.away} faded={winner === 'home'} />
            <SideName team={match.home} faded={winner === 'away'} />
            <div className="flex flex-col items-center gap-1.5 self-start sm:flex-row sm:justify-center sm:gap-2">
              {match.status === 'scheduled' ? (
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white/85">
                  <LocalTime iso={match.kickoff_at} mode="day" timeZone={match.timezone} />
                </span>
              ) : match.status === 'finished' ? (
                <span className="whitespace-nowrap rounded-full bg-volt px-3 py-1 text-xs font-bold uppercase tracking-wider text-ink">
                  Full time
                </span>
              ) : null}
              {match.status === 'finished' ? (
                <TrustBadge trust={match.trust} />
              ) : (
                <StatusChip status={match.status} />
              )}
            </div>
            <SideName team={match.away} faded={winner === 'home'} />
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
          {match.status === 'scheduled' && (
            <p className="mt-6 flex justify-center">
              <Link
                href={`/share/match/${match.id}`}
                className="rounded-full bg-volt px-5 py-2.5 font-display font-bold uppercase text-ink"
              >
                Create match poster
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
        <Timeline
          match={match}
          events={events}
          canEdit={!!permission}
          homePlayers={homePlayers}
          awayPlayers={awayPlayers}
        />
        {(photos.length > 0 || photoRights.canAdd) && (
          <MatchPhotos
            matchId={match.id}
            photos={photos}
            canAdd={photoRights.canAdd}
            canModerate={photoRights.canModerate}
            meId={photoRights.meId}
          />
        )}
      </div>
    </div>
  )
}

const isUnknownGoal = (e: EventRow) => e.type === 'goal' && !e.scorer && !e.assist

function SideBadge({ team, faded }: { team: MatchRow['home']; faded: boolean }) {
  return (
    <Link
      href={`/teams/${team.slug}`}
      tabIndex={-1}
      aria-hidden
      className={cx('flex justify-center hover:opacity-90', faded && 'opacity-60')}
    >
      <TeamBadge
        name={team.name}
        shortName={team.short_name}
        color={team.primary_color}
        logoPath={team.logo_path}
        size="xl"
        className="size-[4.5rem] rounded-2xl text-2xl sm:size-24 sm:rounded-3xl sm:text-3xl"
      />
    </Link>
  )
}

function SideName({ team, faded }: { team: MatchRow['home']; faded: boolean }) {
  return (
    <Link
      href={`/teams/${team.slug}`}
      className={cx(
        'self-start text-center font-display text-base font-extrabold uppercase leading-tight [overflow-wrap:anywhere] hover:opacity-90 sm:text-2xl',
        faded && 'opacity-60',
      )}
    >
      {team.name}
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

function Timeline({
  match,
  events,
  canEdit,
  homePlayers,
  awayPlayers,
}: {
  match: MatchRow
  events: EventRow[]
  canEdit: boolean
  homePlayers: Awaited<ReturnType<typeof getActivePlayers>>
  awayPlayers: Awaited<ReturnType<typeof getActivePlayers>>
}) {
  // A locked result refuses edits, so don't offer them (a concluded tournament says so on save).
  const canName = canEdit && !match.locked_at
  return (
    <section className="rounded-3xl bg-white p-5 ring-1 ring-ink/5 sm:p-6">
      <h2 className="mb-4 font-display text-2xl font-extrabold uppercase">Match events</h2>
      {!isPlayed(match.status) && events.length > 0 && (
        <p className="mb-3 rounded-2xl bg-live/10 p-3 text-sm">
          Only scorekeepers can see these: the match isn’t live, so they stay hidden from everyone else.
        </p>
      )}
      {events.length === 0 ? (
        <p className="py-4 text-center text-sm text-ink/65">
          {match.status === 'scheduled'
            ? 'Kick-off hasn’t happened yet. Goals and cards show here once the match is live.'
            : match.status === 'postponed'
              ? 'This match was postponed.'
              : match.status === 'cancelled'
                ? 'This match was cancelled.'
                : 'No goals or cards logged.'}
        </p>
      ) : (
        <ol className="relative flex flex-col gap-1">
          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink/10" aria-hidden />
          {events.map((e) => {
            const isHome = e.team_id === match.home.id
            const detail = (
              <div className={cx('flex min-w-0 flex-col', isHome ? 'items-end text-right' : 'items-start')}>
                <span className="max-w-full truncate font-semibold">
                  {e.scorer ? (
                    e.scorer.display_name
                  ) : canName && e.type !== 'motm' ? (
                    <UnknownPlayerPicker
                      matchId={match.id}
                      eventId={e.id}
                      type={e.type}
                      teamName={isHome ? match.home.name : match.away.name}
                      players={isHome ? homePlayers : awayPlayers}
                    />
                  ) : (
                    'Unknown player'
                  )}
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
              <li
                key={e.id}
                className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 py-2"
              >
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
  const supabase = await createClient()
  // Teams nobody runs on The Scout can't confirm, so they aren't asked to.
  const { data: onScout } = await supabase.rpc('team_on_scout', { p_team: opp.id })
  const base = {
    opponent: opp.name,
    opponentOnScout: onScout !== false,
    canBeConfirmed: true,
    nextReminder: null,
    canRemind: false,
  }
  if (!me) return { ...base, isLogger: false, canAnswer: false }
  const managed = await getMyManagedTeams()
  const isLogger = match.created_by === me.id || managed.some((t) => t.id === match.logged_by_team)
  // Same rule as the DB (respond_friendly): an admin of the other team who didn't log it.
  const canAnswer = match.created_by !== me.id && managed.some((t) => t.id === opp.id)
  let canBeConfirmed = true
  let nextReminder: string | null = null
  if (isLogger && match.trust === 'pending' && base.opponentOnScout) {
    const [can, next] = await Promise.all([
      supabase.rpc('friendly_can_be_confirmed', { p_match: match.id }),
      // Logging team, still waiting: when can they nudge the opponent again?
      supabase.rpc('friendly_next_reminder', { p_match: match.id }),
    ])
    canBeConfirmed = can.data !== false
    nextReminder = next.data ?? null
  }
  const canRemind = !!nextReminder && new Date(nextReminder).getTime() <= Date.now()
  return { ...base, isLogger, canAnswer, canBeConfirmed, nextReminder, canRemind }
}

function FriendlyPanel(props: {
  match: FriendlyMatch
  opponent: string
  opponentOnScout: boolean
  canBeConfirmed: boolean
  isLogger: boolean
  canAnswer: boolean
  nextReminder: string | null
  canRemind: boolean
}) {
  const { match, isLogger } = props
  const status = <FriendlyStatus {...props} />
  const canDelete = isLogger && match.trust !== 'confirmed'
  if (!canDelete) return status
  return (
    <div className="flex flex-col gap-3">
      {status}
      <div className="flex justify-end">
        <ActionButton
          action={deleteMatch.bind(null, match.id, '/teams')}
          confirm="Delete this friendly result? Its goals and cards are removed from everyone's stats."
          className="rounded-full px-4 py-2 text-sm font-semibold text-live ring-1 ring-live/30 hover:bg-live/10"
          pendingLabel="Deleting…"
        >
          Delete result
        </ActionButton>
      </div>
    </div>
  )
}

function FriendlyStatus({
  match,
  opponent,
  opponentOnScout,
  canBeConfirmed,
  isLogger,
  canAnswer,
  nextReminder,
  canRemind,
}: {
  match: FriendlyMatch
  opponent: string
  opponentOnScout: boolean
  canBeConfirmed: boolean
  isLogger: boolean
  canAnswer: boolean
  nextReminder: string | null
  canRemind: boolean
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
  if (match.trust === 'pending' && isLogger && !opponentOnScout)
    return (
      <p className="rounded-3xl bg-white p-5 text-sm ring-1 ring-ink/5">
        <b>{opponent}</b> isn’t on The Scout, so there’s nobody to confirm this result.{' '}
        {match.locked_at ? 'It’s locked.' : 'Lock it from the scorekeeper tools when it’s final.'}
      </p>
    )
  if (match.trust === 'pending' && isLogger && !canBeConfirmed)
    return (
      <p className="rounded-3xl bg-white p-5 text-sm ring-1 ring-ink/5">
        Nobody else runs <b>{opponent}</b> on The Scout, and a result can’t be confirmed by whoever logged it,
        so it stays Pending. Give someone else admin access to {opponent} (its team page → Manage) and they
        can confirm it.
      </p>
    )
  if (match.trust === 'pending' && isLogger)
    return (
      <section
        aria-label="Waiting for confirmation"
        className="flex flex-col gap-3 rounded-3xl bg-white p-5 text-sm ring-1 ring-ink/5 sm:flex-row sm:items-center sm:justify-between"
      >
        <p>
          Waiting for <b>{opponent}</b> to confirm. Their admins got a notification.
        </p>
        {canRemind ? (
          <ActionButton
            action={remindFriendly.bind(null, match.id)}
            pendingLabel="Sending…"
            className="shrink-0 self-start rounded-full bg-ink px-5 py-2 text-sm font-bold text-white sm:self-auto"
          >
            <BellRing className="size-4" aria-hidden /> Send reminder
          </ActionButton>
        ) : (
          nextReminder && (
            <p className="shrink-0 text-xs text-ink/65">
              Next reminder possible <LocalTime iso={nextReminder} />
            </p>
          )
        )}
      </section>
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
