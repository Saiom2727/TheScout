import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BellRing, ChevronLeft, CircleDot, MapPin, Star, X } from 'lucide-react'
import { z } from 'zod'
import { EVENT_LABELS, isPlayed, type EventRow, type MatchRow } from '@/lib/sports/types'
import { deleteMatch, deleteMatchEvent } from '@/features/matches/actions'
import { LiveRefresher, ScorekeeperPanel, UnknownPlayerPicker } from '@/features/matches/components'
import { StatusChip, TrustBadge } from '@/features/matches/match-card'
import { runningScores } from '@/features/matches/running-score'
import { MatchPanel } from '@/features/matches/score-fabric'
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
import { ButtonLink } from '@/ui/button'
import { kitOf, matchKits } from '@/ui/kit'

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

  const backHref = match.edition ? `/tournaments/${match.edition.slug}` : '/tournaments'

  return (
    <div>
      {match.status !== 'finished' && match.status !== 'cancelled' && <LiveRefresher matchId={match.id} />}
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 text-sm sm:px-6">
        <Link
          href={backHref}
          className="inline-flex min-w-0 items-center gap-1 font-semibold text-ink/75 hover:text-ink"
        >
          <ChevronLeft className="size-4 shrink-0" aria-hidden />
          <span className="truncate">
            {match.edition
              ? `${match.edition.competition.name} ${match.edition.season_label}`
              : match.kind === 'friendly'
                ? 'Friendly'
                : 'Tournaments'}
          </span>
        </Link>
        {match.round_label && <span className="shrink-0 font-semibold">{match.round_label}</span>}
      </div>
      <section>
        <MatchPanel
          match={match}
          linkTeams
          middle={
            played ? undefined : match.kickoff_at ? (
              <LocalTime iso={match.kickoff_at} mode="time" timeZone={match.timezone} />
            ) : (
              'VS'
            )
          }
        />
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 pt-3.5 text-[15px] sm:px-6">
          {match.status === 'scheduled' ? (
            <span className="font-bold">
              <LocalTime iso={match.kickoff_at} mode="day" timeZone={match.timezone} />
            </span>
          ) : match.status === 'finished' ? (
            <span className="font-bold">Full time</span>
          ) : null}
          {played && match.home_pens != null && match.away_pens != null && (
            <span className="font-semibold">
              Pens {match.home_pens}–{match.away_pens}
            </span>
          )}
          {match.status === 'finished' ? (
            <TrustBadge trust={match.trust} />
          ) : (
            <StatusChip status={match.status} />
          )}
          {match.venue && (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-ink/65">
              <MapPin className="size-4 shrink-0" aria-hidden /> {match.venue}
            </span>
          )}
          {match.status === 'finished' && (
            <ButtonLink href={`/share/match/${match.id}`} size="sm" className="sm:ml-auto">
              Create share card
            </ButtonLink>
          )}
          {match.status === 'scheduled' && (
            <ButtonLink href={`/share/match/${match.id}`} size="sm" className="sm:ml-auto">
              Create match poster
            </ButtonLink>
          )}
        </div>
      </section>

      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-8 sm:px-6">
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

function EventIcon({ type }: { type: EventRow['type'] }) {
  if (type === 'yellow_card')
    return <span className="inline-block h-5 w-3.5 bg-yellow-400" role="img" aria-label="Yellow card" />
  if (type === 'red_card' || type === 'second_yellow')
    return <span className="inline-block h-5 w-3.5 bg-live" role="img" aria-label={EVENT_LABELS[type]} />
  const Icon = type === 'penalty_miss' ? X : type === 'motm' ? Star : CircleDot
  return (
    <span role="img" aria-label={type === 'penalty_miss' ? 'Missed penalty' : EVENT_LABELS[type]}>
      <Icon className="size-5" aria-hidden />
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
  const running = runningScores(events, match)
  const [homeKit, awayKit] = matchKits(kitOf(match.home), kitOf(match.away))
  return (
    <section>
      <h2 className="mb-3 font-display text-2xl font-extrabold">Match events</h2>
      {!isPlayed(match.status) && events.length > 0 && (
        <p className="mb-3 rounded-2xl bg-live/10 p-3 text-sm">
          Only scorekeepers can see these: the match isn’t live, so they stay hidden from everyone else.
        </p>
      )}
      {events.length === 0 ? (
        <p className="border-t border-ink/15 py-4 text-sm text-ink/65">
          {match.status === 'scheduled'
            ? 'Kick-off hasn’t happened yet. Goals and cards show here once the match is live.'
            : match.status === 'postponed'
              ? 'This match was postponed.'
              : match.status === 'cancelled'
                ? 'This match was cancelled.'
                : 'No goals or cards logged.'}
        </p>
      ) : (
        <ol>
          {events.map((e) => {
            const isHome = e.team_id === match.home.id
            const detail = (
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="max-w-full truncate text-base font-semibold">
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
                    <span className="ml-1 text-xs font-medium text-ink/65">(P)</span>
                  )}
                </span>
                {e.assist && (
                  <span className="truncate text-[13px] text-ink/65">assist {e.assist.display_name}</span>
                )}
              </div>
            )
            return (
              <li
                key={e.id}
                className="flex min-h-14 items-center gap-3 border-t border-ink/15 py-2 last:border-b"
              >
                <span className="sr-only">
                  {e.minute != null ? `${e.minute}′ ` : ''}
                  {EVENT_LABELS[e.type]}, {isHome ? match.home.name : match.away.name}:
                </span>
                {/* Which side it was, in the shirt colour used on the scoreboard. */}
                <span
                  aria-hidden
                  className="h-8 w-1.5 shrink-0 ring-1 ring-ink/15"
                  style={{ background: isHome ? homeKit.color : awayKit.color }}
                />
                <span aria-hidden className="w-9 shrink-0 text-[15px] tabular-nums text-ink/65">
                  {e.minute != null ? `${e.minute}′` : '–'}
                </span>
                {detail}
                <EventIcon type={e.type} />
                {running?.has(e.id) && (
                  <span
                    aria-hidden
                    className="w-12 shrink-0 text-right font-display text-xl font-extrabold tabular-nums"
                  >
                    {running.get(e.id)}
                  </span>
                )}
                {canEdit && (
                  <ActionButton
                    action={deleteMatchEvent.bind(null, e.id, match.id)}
                    confirm={`Remove this ${EVENT_LABELS[e.type].toLowerCase()}?`}
                    ariaLabel={`Remove ${EVENT_LABELS[e.type].toLowerCase()}${e.scorer ? ` by ${e.scorer.display_name}` : ''}`}
                    className="px-2 py-1 text-xs text-ink/65 hover:bg-live/10 hover:text-live"
                  >
                    ✕
                  </ActionButton>
                )}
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
          className="px-4 py-2 text-sm font-semibold text-live ring-1 ring-live/30 hover:bg-live/10"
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
      <section aria-label="Confirm result" className="flex flex-col gap-4 rounded-3xl bg-ink/5 p-5">
        <p className="font-semibold">
          The other team logged this result. Is {match.home_score}–{match.away_score} right?
        </p>
        <div className="flex flex-wrap items-start gap-4">
          <ActionButton
            action={confirmFriendly.bind(null, match.id)}
            className="bg-ink px-5 py-2 text-sm font-bold text-white"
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
      <p className="rounded-3xl bg-white p-5 text-sm ring-1 ring-ink/10">
        <b>{opponent}</b> isn’t on The Scout, so there’s nobody to confirm this result.{' '}
        {match.locked_at ? 'It’s locked.' : 'Lock it from the scorekeeper tools when it’s final.'}
      </p>
    )
  if (match.trust === 'pending' && isLogger && !canBeConfirmed)
    return (
      <p className="rounded-3xl bg-white p-5 text-sm ring-1 ring-ink/10">
        Nobody else runs <b>{opponent}</b> on The Scout, and a result can’t be confirmed by whoever logged it,
        so it stays Pending. Give someone else admin access to {opponent} (its team page → Manage) and they
        can confirm it.
      </p>
    )
  if (match.trust === 'pending' && isLogger)
    return (
      <section
        aria-label="Waiting for confirmation"
        className="flex flex-col gap-3 rounded-3xl bg-white p-5 text-sm ring-1 ring-ink/10 sm:flex-row sm:items-center sm:justify-between"
      >
        <p>
          Waiting for <b>{opponent}</b> to confirm. Their admins got a notification.
        </p>
        {canRemind ? (
          <ActionButton
            action={remindFriendly.bind(null, match.id)}
            pendingLabel="Sending…"
            className="shrink-0 self-start bg-ink px-5 py-2 text-sm font-bold text-white sm:self-auto"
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
              className="self-start bg-ink px-5 py-2 text-sm font-bold text-white"
            >
              Resubmit for confirmation
            </ActionButton>
          </>
        )}
      </section>
    )
  return null
}
