import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { ChevronLeft, MapPin } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { getMatch, getMatchEvents, getTeamMembers, getViewer } from '@/lib/sports/queries'
import { matchWinner } from '@/lib/sports/format'
import { deleteMatchEvent } from '@/app/actions/sports'
import { EVENT_LABELS, type Match, type MatchEvent } from '@/lib/sports/types'
import TeamBadge from '@/app/components/sports/TeamBadge'
import { StatusChip } from '@/app/components/sports/MatchCard'
import { LocalTime } from '@/app/components/sports/FormBits'
import ConfirmButton from '@/app/components/sports/ConfirmButton'
import LiveRefresher from './LiveRefresher'
import MatchControls from './MatchControls'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const m = await getMatch(id)
  if (!m) return { title: 'Match' }
  const score = m.status === 'finished' || m.status === 'live' ? ` ${m.home_score}–${m.away_score} ` : ' vs '
  return { title: `${m.home.name}${score}${m.away.name}` }
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [match, user] = await Promise.all([getMatch(id), getViewer()])
  if (!match) notFound()

  const supabase = await createClient()
  const [events, { data: perm }] = await Promise.all([
    getMatchEvents(id),
    supabase.from('matches').select('created_by, tournament:tournaments(host_id)').eq('id', id).single(),
  ])
  const hostId = (perm?.tournament as unknown as { host_id: string } | null)?.host_id ?? perm?.created_by
  const canManage = !!user && user.id === hostId

  const [homeRoster, awayRoster] = canManage
    ? await Promise.all([getTeamMembers(match.home.id), getTeamMembers(match.away.id)])
    : [[], []]

  const winner = matchWinner(match)
  const showScore = match.status === 'live' || match.status === 'finished'
  const backHref = match.tournament ? `/tournaments/${match.tournament.slug}` : '/tournaments'

  return (
    <div>
      {(match.status === 'live' || match.status === 'scheduled') && <LiveRefresher matchId={match.id} />}

      {/* Scoreboard */}
      <section className="relative overflow-hidden bg-ink text-white">
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 opacity-50"
          style={{ background: `linear-gradient(90deg, ${match.home.primary_color}, transparent)` }}
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-50"
          style={{ background: `linear-gradient(270deg, ${match.away.primary_color}, transparent)` }}
        />
        <div className="relative mx-auto max-w-4xl px-4 pb-10 pt-6 sm:px-6">
          <div className="mb-6 flex items-center justify-between text-sm">
            <Link href={backHref} className="inline-flex items-center gap-1 font-semibold text-white/70 hover:text-white">
              <ChevronLeft className="size-4" />
              {match.tournament?.name ?? 'Tournaments'}
            </Link>
            {match.round && <span className="font-display font-bold uppercase tracking-widest text-white/60">{match.round}</span>}
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8">
            <TeamSide team={match.home} faded={winner === 'away'} />
            <div className="text-center">
              {showScore ? (
                <div className="flex items-center gap-2 font-display text-6xl font-extrabold italic tabular-nums leading-none sm:text-8xl">
                  <span className={winner === 'away' ? 'text-white/40' : ''}>{match.home_score}</span>
                  <span className="text-white/30">–</span>
                  <span className={winner === 'home' ? 'text-white/40' : ''}>{match.away_score}</span>
                </div>
              ) : (
                <div className="font-display text-4xl font-extrabold italic text-volt sm:text-6xl">
                  {match.kickoff_at ? <LocalTime iso={match.kickoff_at} mode="time" /> : 'VS'}
                </div>
              )}
              {match.home_penalties != null && match.away_penalties != null && (
                <div className="mt-1 text-sm font-semibold text-white/60">
                  Pens {match.home_penalties}–{match.away_penalties}
                </div>
              )}
              <div className="mt-3 flex justify-center">
                {match.status === 'scheduled' ? (
                  <span className="chip bg-white/10 text-white/70">
                    <LocalTime iso={match.kickoff_at} mode="day" />
                  </span>
                ) : match.status === 'finished' ? (
                  <span className="chip bg-volt text-ink">Full time</span>
                ) : (
                  <StatusChip status={match.status} />
                )}
              </div>
            </div>
            <TeamSide team={match.away} faded={winner === 'home'} />
          </div>

          {match.venue && (
            <p className="mt-6 flex items-center justify-center gap-1.5 text-sm text-white/50">
              <MapPin className="size-4" /> {match.venue}
            </p>
          )}
        </div>
      </section>

      <div className="mx-auto grid max-w-4xl gap-8 px-4 py-8 sm:px-6">
        {canManage && (
          <MatchControls
            match={match}
            homeRoster={homeRoster.filter((m) => m.role === 'player')}
            awayRoster={awayRoster.filter((m) => m.role === 'player')}
            backHref={backHref}
          />
        )}
        <Timeline match={match} events={events} canManage={canManage} />
      </div>
    </div>
  )
}

function TeamSide({ team, faded }: { team: Match['home']; faded: boolean }) {
  return (
    <Link href={`/teams/${team.slug}`} className={`flex flex-col items-center gap-3 text-center transition-opacity hover:opacity-80 ${faded ? 'opacity-60' : ''}`}>
      <TeamBadge name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="xl" />
      <span className="font-display text-lg font-extrabold uppercase leading-tight sm:text-2xl">{team.name}</span>
    </Link>
  )
}

function EventIcon({ type }: { type: MatchEvent['type'] }) {
  if (type === 'yellow_card') return <span className="inline-block h-4 w-3 rounded-sm bg-yellow-400" aria-label="Yellow card" />
  if (type === 'red_card') return <span className="inline-block h-4 w-3 rounded-sm bg-live" aria-label="Red card" />
  if (type === 'penalty_miss') return <span aria-label="Missed penalty">❌</span>
  return <span aria-label={EVENT_LABELS[type]}>⚽</span>
}

function Timeline({ match, events, canManage }: { match: Match; events: MatchEvent[]; canManage: boolean }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="section-title">Match events</h2>
      {events.length === 0 ? (
        <p className="py-4 text-center text-sm text-ink/40">
          {match.status === 'scheduled' ? 'Kick-off hasn’t happened yet.' : 'No goals or cards logged.'}
        </p>
      ) : (
        <ol className="relative flex flex-col gap-1">
          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink/10" aria-hidden />
          {events.map((e) => {
            const isHome = e.team_id === match.home.id
            const detail = (
              <div className={`flex min-w-0 flex-col ${isHome ? 'items-end text-right' : 'items-start'}`}>
                <span className="truncate font-semibold">
                  {e.scorer?.display_name ?? 'Unknown player'}
                  {e.type === 'own_goal' && <span className="ml-1 text-xs font-bold text-live">(OG)</span>}
                  {e.type === 'penalty_goal' && <span className="ml-1 text-xs font-bold text-ink/40">(P)</span>}
                </span>
                {e.assist && <span className="truncate text-xs text-ink/50">assist {e.assist.display_name}</span>}
              </div>
            )
            return (
              <li key={e.id} className="group relative grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2">
                <div className="flex items-center justify-end gap-2">{isHome && <>{detail}<EventIcon type={e.type} /></>}</div>
                <span className="relative z-10 grid h-7 min-w-11 place-items-center rounded-full bg-ink px-2 font-display text-sm font-bold text-white tabular-nums">
                  {e.minute != null ? `${e.minute}'` : '–'}
                </span>
                <div className="flex items-center gap-2">
                  {!isHome && <><EventIcon type={e.type} />{detail}</>}
                  {canManage && (
                    <span className={isHome ? 'ml-auto' : 'ml-auto'}>
                      <ConfirmButton
                        action={deleteMatchEvent.bind(null, e.id)}
                        confirm={`Remove this ${EVENT_LABELS[e.type].toLowerCase()}?`}
                        label="Remove event"
                        className="btn-ghost px-2 py-1 text-xs opacity-60 hover:!text-live group-hover:opacity-100"
                      >
                        ✕
                      </ConfirmButton>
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
