'use client'

import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Minus, Plus, Radio } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { MatchRow, MatchStatus } from '@/lib/sports/types'
import { utcToZonedLocal } from '@/lib/time'
import { ActionButton } from '@/ui/client'
import { cx } from '@/ui/cx'
import { ActionForm, Field, FormAlert, SelectField, SubmitButton } from '@/ui/form'
import { TeamBadge } from '@/ui/team-badge'
import {
  addMatchEvent,
  adjustScore,
  deleteMatch,
  lockMatch,
  setMatchStatus,
  undoLastEvent,
  updateMatchDetails,
} from './actions'

/** Re-renders the page when this match or its events change (Supabase Realtime). */
export function LiveRefresher({ matchId }: { matchId: string }) {
  const router = useRouter()
  useEffect(() => {
    const supabase = createClient()
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(() => router.refresh(), 250)
    }
    const channel = supabase
      .channel(`match-${matchId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'v2', table: 'matches', filter: `id=eq.${matchId}` },
        refresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'v2', table: 'match_events', filter: `match_id=eq.${matchId}` },
        refresh,
      )
      .subscribe()
    return () => {
      clearTimeout(timer)
      void supabase.removeChannel(channel)
    }
  }, [matchId, router])
  return null
}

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
  { value: 'second_yellow', label: '🟨🟥 Second yellow' },
  { value: 'red_card', label: '🟥 Red card' },
  { value: 'motm', label: '⭐ Player of the match' },
  { value: 'penalty_miss', label: '❌ Missed penalty' },
]

type Player = { id: string; display_name: string; jersey_number: number | null }

export function ScorekeeperPanel({
  match,
  homePlayers,
  awayPlayers,
  canDelete,
  canLock,
  friendly,
  unknownGoals,
  backHref,
}: {
  match: MatchRow
  homePlayers: Player[]
  awayPlayers: Player[]
  canDelete: boolean
  canLock: boolean
  friendly: boolean
  unknownGoals: { home: number; away: number }
  backHref: string
}) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn()
      setError(r.ok ? null : (r.error ?? 'Something went wrong.'))
    })

  return (
    <section aria-label="Scorekeeper" className="overflow-hidden rounded-3xl bg-white ring-1 ring-ink/5">
      <div className="flex items-center gap-2 bg-volt px-5 py-3">
        <Radio className="size-4" aria-hidden />
        <h2 className="font-display text-lg font-extrabold uppercase">Scorekeeper</h2>
        <span className="ml-auto text-xs font-semibold text-ink/75">
          {friendly ? 'Only your team’s admins see this' : 'Only organisers and scorekeepers see this'}
        </span>
      </div>
      <div className="flex flex-col gap-6 p-5">
        {error && (
          <p role="alert" className="rounded-xl bg-live/10 px-4 py-3 text-sm font-semibold text-live">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/matches/${match.id}/score`}
            className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-white"
          >
            Open Tap-Pad
          </a>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => undoLastEvent(match.id))}
            className="rounded-full bg-ink/5 px-4 py-2 text-sm font-bold text-ink/75 hover:bg-ink/10"
          >
            Undo last event
          </button>
          {canLock && match.status === 'finished' && !(friendly && match.trust === 'confirmed') && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => lockMatch(match.id, !match.locked_at))}
              className="rounded-full bg-volt px-4 py-2 text-sm font-bold text-ink"
            >
              {match.locked_at ? 'Unlock result' : friendly ? 'Lock result' : 'Lock result (Verified)'}
            </button>
          )}
        </div>
        <div>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-ink/65">Status</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Match status">
            {STATUS_OPTIONS.map((s) => (
              <button
                key={s.value}
                type="button"
                disabled={pending}
                aria-pressed={match.status === s.value}
                onClick={() => run(() => setMatchStatus(match.id, s.value))}
                className={cx(
                  'rounded-full px-4 py-2 text-sm font-bold transition-colors',
                  match.status === s.value ? 'bg-ink text-white' : 'bg-ink/5 text-ink/75 hover:bg-ink/10',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-ink/65">
            Quick score (scorer unknown)
          </p>
          <div className="grid grid-cols-2 gap-3">
            {([true, false] as const).map((home) => {
              const team = home ? match.home : match.away
              const score = home ? match.home_score : match.away_score
              return (
                <div key={String(home)} className="flex items-center gap-2 rounded-2xl bg-paper p-2 sm:p-3">
                  <TeamBadge
                    name={team.name}
                    shortName={team.short_name}
                    color={team.primary_color}
                    logoPath={team.logo_path}
                    size="sm"
                  />
                  <button
                    type="button"
                    aria-label={`Remove a goal from ${team.name}`}
                    disabled={pending || score === 0}
                    onClick={() => run(() => adjustScore(match.id, home, -1))}
                    className="grid size-9 place-items-center rounded-full bg-white ring-1 ring-ink/10 disabled:opacity-30"
                  >
                    <Minus className="size-4" aria-hidden />
                  </button>
                  <span
                    className="flex-1 text-center font-display text-4xl font-extrabold tabular-nums"
                    aria-label={`${team.name} score`}
                  >
                    {score}
                  </span>
                  <button
                    type="button"
                    aria-label={`Add a goal to ${team.name}`}
                    disabled={pending}
                    onClick={() => run(() => adjustScore(match.id, home, 1))}
                    className="grid size-9 place-items-center rounded-full bg-ink text-white disabled:opacity-30"
                  >
                    <Plus className="size-4" aria-hidden />
                  </button>
                </div>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-ink/65">Logging a goal below updates the score for you.</p>
        </div>

        <EventForm
          match={match}
          homePlayers={homePlayers}
          awayPlayers={awayPlayers}
          unknownGoals={unknownGoals}
        />

        <details className="rounded-2xl bg-paper p-4">
          <summary className="cursor-pointer font-display text-base font-bold uppercase">
            Match details
          </summary>
          <DetailsForm match={match} />
          {canDelete && (
            <div className="mt-6 border-t border-ink/10 pt-4">
              <ActionButton
                action={deleteMatch.bind(null, match.id, backHref)}
                confirm="Delete this match and all its events?"
                className="rounded-full px-3 py-1.5 text-sm font-semibold text-live hover:bg-live/10"
              >
                Delete match
              </ActionButton>
            </div>
          )}
        </details>
      </div>
    </section>
  )
}

function EventForm({
  match,
  homePlayers,
  awayPlayers,
  unknownGoals,
}: {
  match: MatchRow
  homePlayers: Player[]
  awayPlayers: Player[]
  unknownGoals: { home: number; away: number }
}) {
  const [state, action] = useActionState(addMatchEvent, null)
  const [side, setSide] = useState<'home' | 'away'>('home')
  const [type, setType] = useState('goal')
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state?.ok) formRef.current?.reset()
  }, [state])
  // The reset puts the select back to its default, so put the state back too.
  const [savedState, setSavedState] = useState(state)
  if (state !== savedState) {
    setSavedState(state)
    if (state?.ok) setType('goal')
  }
  const team = side === 'home' ? match.home : match.away
  const players = side === 'home' ? homePlayers : awayPlayers
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const option = (p: Player) => (
    <option key={p.id} value={p.id}>
      {p.jersey_number != null ? `#${p.jersey_number} ` : ''}
      {p.display_name}
    </option>
  )

  return (
    <ActionForm
      ref={formRef}
      action={action}
      className="flex flex-col gap-4 rounded-2xl border-2 border-ink/10 p-4"
    >
      <h3 className="font-display text-lg font-extrabold uppercase">Log an event</h3>
      <input type="hidden" name="match_id" value={match.id} />
      <input type="hidden" name="team_id" value={team.id} />
      <div role="radiogroup" aria-label="Team" className="grid grid-cols-2 gap-2">
        {(['home', 'away'] as const).map((s) => {
          const t = s === 'home' ? match.home : match.away
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={side === s}
              onClick={() => setSide(s)}
              className={cx(
                'flex items-center gap-2 rounded-xl border-2 p-2 text-left text-sm font-semibold',
                side === s ? 'border-ink bg-ink text-white' : 'border-ink/10 hover:border-ink/30',
              )}
            >
              <TeamBadge
                name={t.name}
                shortName={t.short_name}
                color={t.primary_color}
                logoPath={t.logo_path}
                size="xs"
              />
              <span className="truncate">{t.name}</span>
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-[1fr_96px] gap-3">
        <SelectField label="Event" name="type" value={type} onChange={(e) => setType(e.target.value)}>
          {EVENT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </SelectField>
        <Field
          label="Minute"
          name="minute"
          type="number"
          min={0}
          max={150}
          placeholder="–"
          hint="Optional"
          errors={errors?.minute}
        />
      </div>
      <div className={cx('grid grid-cols-1 gap-3', type === 'goal' && 'sm:grid-cols-2')}>
        <SelectField
          key={`p-${side}`}
          label={type === 'own_goal' ? `Player (${team.name})` : 'Player'}
          name="membership_id"
          defaultValue=""
        >
          <option value="">Unknown / not listed</option>
          {players.map(option)}
        </SelectField>
        {type === 'goal' && (
          <SelectField
            key={`a-${side}`}
            label="Assist"
            name="assist_membership_id"
            defaultValue=""
            errors={errors?.assist_membership_id}
          >
            <option value="">None</option>
            {players.map(option)}
          </SelectField>
        )}
      </div>
      {isGoal(type) && match.status === 'finished' && (
        <p className="rounded-xl bg-paper px-3 py-2 text-xs text-ink/75">
          {(() => {
            // An own goal counts for the other side, so it fills in their unknown goal.
            const forHome = type === 'own_goal' ? side === 'away' : side === 'home'
            const left = forHome ? unknownGoals.home : unknownGoals.away
            const name = forHome ? match.home.name : match.away.name
            return left > 0
              ? `Full time: this fills in one of ${name}’s ${left} unknown goal${left === 1 ? '' : 's'}, so the score stays the same.`
              : `${name} has no unknown goals left, so this adds a goal to the score.`
          })()}
        </p>
      )}
      {players.length === 0 && (
        <p className="text-xs text-ink/65">
          {team.name} has no players registered yet; add them on the team’s roster page to track scorers.
        </p>
      )}
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Logging…">
        Log{' '}
        {EVENT_OPTIONS.find((o) => o.value === type)
          ?.label.slice(2)
          .trim()
          .toLowerCase()}
      </SubmitButton>
    </ActionForm>
  )
}

const isGoal = (t: string) => t === 'goal' || t === 'penalty_goal' || t === 'own_goal'

function DetailsForm({ match }: { match: MatchRow }) {
  const [state, action] = useActionState(updateMatchDetails, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="mt-4 flex flex-col gap-4">
      <input type="hidden" name="match_id" value={match.id} />
      <input type="hidden" name="timezone" value={match.timezone} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field
          label={`Kick-off (${match.timezone})`}
          name="kickoff_local"
          type="datetime-local"
          defaultValue={utcToZonedLocal(match.kickoff_at, match.timezone)}
        />
        <Field label="Round" name="round_label" defaultValue={match.round_label ?? ''} />
        <Field label="Venue" name="venue" defaultValue={match.venue ?? ''} />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-ink/65">
          Penalty shoot-out
        </legend>
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={match.home.name}
            name="home_pens"
            type="number"
            min={0}
            max={50}
            defaultValue={match.home_pens ?? ''}
          />
          <Field
            label={match.away.name}
            name="away_pens"
            type="number"
            min={0}
            max={50}
            defaultValue={match.away_pens ?? ''}
            errors={errors?.away_pens}
          />
        </div>
      </fieldset>
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Saving…">
        Save details
      </SubmitButton>
    </ActionForm>
  )
}
