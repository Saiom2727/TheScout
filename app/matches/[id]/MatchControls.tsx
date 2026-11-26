'use client'

import { useActionState, useState, useTransition } from 'react'
import { Minus, Plus, Radio } from 'lucide-react'
import {
  addMatchEvent,
  adjustScore,
  deleteMatch,
  setMatchStatus,
  updateMatchDetails,
} from '@/app/actions/sports'
import { FormMessage, LocalDateTimeInput, SubmitButton, TzField } from '@/app/components/sports/FormBits'
import ConfirmButton from '@/app/components/sports/ConfirmButton'
import TeamBadge from '@/app/components/sports/TeamBadge'
import type { Match, MatchStatus, TeamMember } from '@/lib/sports/types'

const STATUS_OPTIONS: { value: MatchStatus; label: string }[] = [
  { value: 'scheduled', label: 'Not started' },
  { value: 'live', label: 'Live' },
  { value: 'finished', label: 'Full time' },
  { value: 'postponed', label: 'Postponed' },
  { value: 'cancelled', label: 'Cancelled' },
]

const EVENT_OPTIONS = [
  { value: 'goal', label: '⚽ Goal' },
  { value: 'penalty_goal', label: '⚽ Penalty goal' },
  { value: 'own_goal', label: '⚽ Own goal' },
  { value: 'yellow_card', label: '🟨 Yellow card' },
  { value: 'red_card', label: '🟥 Red card' },
  { value: 'penalty_miss', label: '❌ Missed penalty' },
]

export default function MatchControls({
  match,
  homeRoster,
  awayRoster,
  backHref,
}: {
  match: Match
  homeRoster: TeamMember[]
  awayRoster: TeamMember[]
  backHref: string
}) {
  const [pending, start] = useTransition()

  return (
    <section className="card overflow-hidden">
      <div className="flex items-center gap-2 bg-volt px-5 py-3">
        <Radio className="size-4" />
        <h2 className="font-display text-lg font-extrabold uppercase">Scorekeeper</h2>
        <span className="ml-auto text-xs font-semibold text-ink/60">Only you can see this</span>
      </div>

      <div className="flex flex-col gap-6 p-5 sm:p-6">
        {/* Status */}
        <div>
          <span className="field-label">Status</span>
          <div className="flex flex-wrap gap-2">
            {STATUS_OPTIONS.map((s) => (
              <button
                key={s.value}
                type="button"
                disabled={pending}
                onClick={() => start(() => setMatchStatus(match.id, s.value))}
                className={`rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                  match.status === s.value ? 'bg-ink text-white' : 'bg-ink/5 text-ink/60 hover:bg-ink/10'
                }`}
              >
                {s.value === 'live' && match.status === 'live' && <span className="live-dot mr-2" />}
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quick score */}
        <div>
          <span className="field-label">Score</span>
          <div className="grid grid-cols-2 gap-3">
            {(['home', 'away'] as const).map((side) => {
              const team = match[side]
              const score = side === 'home' ? match.home_score : match.away_score
              return (
                <div key={side} className="flex items-center gap-2 rounded-2xl bg-paper p-2 sm:gap-3 sm:p-3">
                  <TeamBadge name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="sm" />
                  <button
                    type="button"
                    aria-label={`Remove goal from ${team.name}`}
                    disabled={pending || score === 0}
                    onClick={() => start(() => adjustScore(match.id, side, -1))}
                    className="grid size-9 place-items-center rounded-full bg-white ring-1 ring-ink/10 disabled:opacity-30"
                  >
                    <Minus className="size-4" />
                  </button>
                  <span className="flex-1 text-center font-display text-4xl font-extrabold tabular-nums">{score}</span>
                  <button
                    type="button"
                    aria-label={`Add goal to ${team.name}`}
                    disabled={pending}
                    onClick={() => start(() => adjustScore(match.id, side, 1))}
                    className="grid size-9 place-items-center rounded-full bg-ink text-white disabled:opacity-30"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-ink/40">
            Use +/– when you don’t know the scorer. Logging a goal below adds it to the score for you.
          </p>
        </div>

        <EventForm match={match} homeRoster={homeRoster} awayRoster={awayRoster} />

        <details className="group rounded-2xl bg-paper p-4">
          <summary className="cursor-pointer list-none font-display text-base font-bold uppercase">
            Match details <span className="text-ink/40 group-open:hidden">+</span>
          </summary>
          <DetailsForm match={match} />
          <div className="mt-6 border-t border-ink/10 pt-4">
            <ConfirmButton
              action={deleteMatch.bind(null, match.id, backHref)}
              confirm="Delete this match and all its events?"
              label="Delete match"
              className="btn-ghost !text-live hover:!bg-live/10"
            />
          </div>
        </details>
      </div>
    </section>
  )
}

function EventForm({ match, homeRoster, awayRoster }: { match: Match; homeRoster: TeamMember[]; awayRoster: TeamMember[] }) {
  const [state, action] = useActionState(addMatchEvent, undefined)
  const [side, setSide] = useState<'home' | 'away'>('home')
  const [type, setType] = useState('goal')
  const team = match[side]
  const roster = side === 'home' ? homeRoster : awayRoster

  return (
    <form action={action} className="flex flex-col gap-4 rounded-2xl border-2 border-ink/10 p-4">
      <h3 className="font-display text-lg font-extrabold uppercase">Log an event</h3>
      <input type="hidden" name="match_id" value={match.id} />
      <input type="hidden" name="team_id" value={team.id} />

      <div className="grid grid-cols-2 gap-2">
        {(['home', 'away'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSide(s)}
            className={`flex items-center gap-2 rounded-xl border-2 p-2 text-left text-sm font-semibold transition-colors ${
              side === s ? 'border-ink bg-ink text-white' : 'border-ink/10 hover:border-ink/30'
            }`}
          >
            <TeamBadge name={match[s].name} shortName={match[s].short_name} logoUrl={match[s].logo_url} color={match[s].primary_color} size="xs" />
            <span className="truncate">{match[s].name}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[1fr_90px] gap-3">
        <div>
          <label className="field-label" htmlFor="ev-type">Event</label>
          <select id="ev-type" name="type" value={type} onChange={(e) => setType(e.target.value)} className="input-field">
            {EVENT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="ev-minute">Min</label>
          <input id="ev-minute" name="minute" type="number" min={0} max={150} placeholder="45" className="input-field" />
        </div>
      </div>

      <div className={`grid gap-3 ${type === 'goal' ? 'sm:grid-cols-2' : ''}`}>
        <div>
          <label className="field-label" htmlFor="ev-player">{type === 'own_goal' ? `Player (${team.name})` : 'Player'}</label>
          <select key={`p-${side}`} id="ev-player" name="member_id" className="input-field" defaultValue="">
            <option value="">Unknown / not listed</option>
            {roster.map((p) => (
              <option key={p.id} value={p.id}>{p.jersey_number != null ? `#${p.jersey_number} ` : ''}{p.display_name}</option>
            ))}
          </select>
        </div>
        {type === 'goal' && (
          <div>
            <label className="field-label" htmlFor="ev-assist">Assist</label>
            <select key={`a-${side}`} id="ev-assist" name="assist_member_id" className="input-field" defaultValue="">
              <option value="">None</option>
              {roster.map((p) => (
                <option key={p.id} value={p.id}>{p.jersey_number != null ? `#${p.jersey_number} ` : ''}{p.display_name}</option>
              ))}
            </select>
          </div>
        )}
      </div>
      {roster.length === 0 && (
        <p className="text-xs text-ink/50">
          {team.name} has no players registered yet. Add them on the team’s roster page to track scorers.
        </p>
      )}

      <FormMessage state={state} />
      <SubmitButton pendingText="Logging…">Log {EVENT_OPTIONS.find((o) => o.value === type)?.label.slice(2).trim().toLowerCase()}</SubmitButton>
    </form>
  )
}

function DetailsForm({ match }: { match: Match }) {
  const [state, action] = useActionState(updateMatchDetails, undefined)
  return (
    <form action={action} className="mt-4 flex flex-col gap-4">
      <input type="hidden" name="id" value={match.id} />
      <TzField />
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="field-label" htmlFor="d-kickoff">Kick-off</label>
          <LocalDateTimeInput id="d-kickoff" name="kickoff_at" iso={match.kickoff_at} className="input-field" />
        </div>
        <div>
          <label className="field-label" htmlFor="d-round">Round</label>
          <input id="d-round" name="round" defaultValue={match.round ?? ''} className="input-field" />
        </div>
        <div>
          <label className="field-label" htmlFor="d-venue">Venue</label>
          <input id="d-venue" name="venue" defaultValue={match.venue ?? ''} className="input-field" />
        </div>
      </div>
      <fieldset>
        <legend className="field-label">Penalty shoot-out (knockouts)</legend>
        <div className="grid grid-cols-2 gap-3">
          <input name="home_penalties" type="number" min={0} max={50} placeholder={match.home.name} defaultValue={match.home_penalties ?? ''} className="input-field" aria-label={`${match.home.name} penalties`} />
          <input name="away_penalties" type="number" min={0} max={50} placeholder={match.away.name} defaultValue={match.away_penalties ?? ''} className="input-field" aria-label={`${match.away.name} penalties`} />
        </div>
      </fieldset>
      <FormMessage state={state} />
      <SubmitButton>Save details</SubmitButton>
    </form>
  )
}
