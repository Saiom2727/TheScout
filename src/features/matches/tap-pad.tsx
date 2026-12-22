'use client'

import Link from 'next/link'
import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, RotateCcw, X } from 'lucide-react'
import type { MatchRow } from '@/lib/sports/types'
import { cx } from '@/ui/cx'
import { Fabric } from '@/ui/fabric'
import { kitOf, matchKits, numberStyle, printStyle } from '@/ui/kit'
import { uuid } from '@/lib/uuid'
import { logTap, setMatchStatus, undoLastEvent } from './actions'

type Player = { id: string; display_name: string; jersey_number: number | null }
type TapType = 'goal' | 'own_goal' | 'penalty_goal' | 'yellow_card' | 'red_card'
type Tap = {
  client_event_id: string
  team_id: string
  type: TapType | 'motm'
  membership_id: string | null
  assist_membership_id: string | null
  minute: number | null
  label: string
}

const BUTTONS: { type: TapType; label: string; cls: string }[] = [
  { type: 'goal', label: 'Goal', cls: 'bg-white text-ink col-span-2 h-24 text-3xl' },
  { type: 'penalty_goal', label: 'Pen goal', cls: 'bg-white/10 h-14' },
  { type: 'own_goal', label: 'Own goal', cls: 'bg-white/10 h-14' },
  { type: 'yellow_card', label: 'Yellow', cls: 'bg-yellow-400 text-ink h-14' },
  { type: 'red_card', label: 'Red', cls: 'bg-live text-white h-14' },
]

/** Pitch-side scoring: big targets, idempotent taps, visible retry, undo. */
export function TapPad({
  match,
  homePlayers,
  awayPlayers,
}: {
  match: MatchRow
  homePlayers: Player[]
  awayPlayers: Player[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [minute, setMinute] = useState<string>('')
  const [sheet, setSheet] = useState<{ side: 'home' | 'away'; type: TapType; scorer?: Player | null } | null>(
    null,
  )
  const [failed, setFailed] = useState<Tap[]>([])
  const [message, setMessage] = useState<string | null>(null)

  // Keep the screen awake while scoring (where supported).
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const nav = navigator as Navigator & {
      wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> }
    }
    nav.wakeLock
      ?.request('screen')
      .then((l) => (lock = l))
      .catch(() => {})
    return () => void lock?.release()
  }, [])

  const send = (tap: Tap) =>
    start(async () => {
      const r = await logTap({ ...tap, match_id: match.id }).catch(() => null)
      if (!r) {
        // Network failure: same client_event_id on retry, so a retry can never double-count.
        setFailed((f) => (f.some((t) => t.client_event_id === tap.client_event_id) ? f : [...f, tap]))
        setMessage('Not saved: No connection')
      } else if (r.ok) {
        setFailed((f) => f.filter((t) => t.client_event_id !== tap.client_event_id))
        setMessage(`${tap.label} ✓`)
        router.refresh()
      } else {
        // The server refused it: retrying the same tap can't succeed, so no Retry chip.
        setFailed((f) => f.filter((t) => t.client_event_id !== tap.client_event_id))
        setMessage(`Not saved: ${r.error}`)
      }
    })

  function finish(scorer: Player | null, assist: Player | null) {
    if (!sheet) return
    const team = sheet.side === 'home' ? match.home : match.away
    send({
      client_event_id: uuid(),
      team_id: team.id,
      type: sheet.type,
      membership_id: scorer?.id ?? null,
      assist_membership_id: assist?.id ?? null,
      minute: minute === '' ? null : Number(minute),
      label: `${BUTTONS.find((b) => b.type === sheet.type)?.label} · ${team.short_name ?? team.name}${scorer ? ` · ${scorer.display_name}` : ''}`,
    })
    setSheet(null)
  }

  const players = sheet ? (sheet.side === 'home' ? homePlayers : awayPlayers) : []
  const choosingAssist = sheet?.type === 'goal' && sheet.scorer !== undefined
  const locked = !!match.locked_at
  const [homeKit, awayKit] = matchKits(kitOf(match.home), kitOf(match.away))

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-2">
        <Link
          href={`/matches/${match.id}`}
          aria-label="Back to match"
          className="grid size-10 place-items-center rounded-full bg-white/10"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <p className="min-w-0 flex-1 truncate text-sm text-white/75">{match.round_label ?? 'Match'}</p>
        <label className="flex items-center gap-2 text-sm text-white/75">
          Min
          <input
            inputMode="numeric"
            value={minute}
            onChange={(e) => setMinute(e.target.value.replace(/\D/g, '').slice(0, 3))}
            className="h-10 w-16 rounded-lg bg-white/10 px-2 text-center text-lg font-bold text-white"
            aria-label="Match minute"
          />
        </label>
      </header>

      <Fabric color={homeKit} away={awayKit} className="-mx-4 grid grid-cols-2 pb-3 pt-4 text-center">
        <p className="min-w-0 pl-8 pr-2 text-lg font-bold">
          <span className="inline-block max-w-full truncate" style={printStyle(homeKit)}>
            {match.home.short_name ?? match.home.name}
          </span>
        </p>
        <p className="min-w-0 pl-2 pr-8 text-lg font-bold">
          <span className="inline-block max-w-full truncate" style={printStyle(awayKit)}>
            {match.away.short_name ?? match.away.name}
          </span>
        </p>
        <p
          className="col-span-2 grid grid-cols-2 font-display text-8xl font-black leading-[0.9] tabular-nums"
          aria-live="polite"
          aria-label={`Score ${match.home_score} to ${match.away_score}`}
        >
          <span>
            <span style={numberStyle(homeKit)}>{match.home_score}</span>
          </span>
          <span>
            <span style={numberStyle(awayKit)}>{match.away_score}</span>
          </span>
        </p>
      </Fabric>

      <div className="flex justify-center gap-2" role="group" aria-label="Match status">
        {(['live', 'finished'] as const).map((st) => (
          <button
            key={st}
            type="button"
            disabled={pending || locked}
            aria-pressed={match.status === st}
            onClick={() =>
              start(async () => {
                const r = await setMatchStatus(match.id, st)
                if (r.ok) router.refresh()
                else setMessage(r.error)
              })
            }
            className={cx(
              'px-5 py-2 text-sm font-bold',
              match.status === st ? 'bg-white text-ink' : 'bg-white/10',
            )}
          >
            {st === 'live' ? 'Live' : 'Full time'}
          </button>
        ))}
      </div>

      {locked ? (
        <p className="rounded-xl bg-white/10 p-4 text-center">
          This result is locked. Unlock it from the match page to change it.
        </p>
      ) : (
        <div className="grid flex-1 grid-cols-2 gap-3">
          {(['home', 'away'] as const).map((side) => (
            <div key={side} className="grid auto-rows-min grid-cols-2 gap-2">
              {BUTTONS.map((b) => (
                <button
                  key={b.type}
                  type="button"
                  disabled={pending}
                  onClick={() => setSheet({ side, type: b.type })}
                  className={cx('rounded-2xl font-display font-extrabold active:scale-95', b.cls)}
                  aria-label={`${b.label} for ${(side === 'home' ? match.home : match.away).name}`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {failed.length > 0 && (
        <div role="alert" className="flex flex-wrap gap-2 rounded-xl bg-live/90 p-3">
          <span className="w-full text-sm font-bold">No connection — not saved yet:</span>
          {failed.map((t) => (
            <button
              key={t.client_event_id}
              type="button"
              onClick={() => send(t)}
              className="bg-white px-3 py-1 text-sm font-bold text-ink"
            >
              Retry {t.label}
            </button>
          ))}
        </div>
      )}

      <footer className="flex items-center gap-3">
        <button
          type="button"
          disabled={pending || locked}
          onClick={() =>
            start(async () => {
              const r = await undoLastEvent(match.id)
              setMessage(r.ok ? 'Last event undone' : r.error)
              router.refresh()
            })
          }
          className="inline-flex h-12 items-center gap-2 bg-white/10 px-5 font-bold"
        >
          <RotateCcw className="size-4" aria-hidden /> Undo
        </button>
        <p role="status" className="min-w-0 flex-1 truncate text-sm text-white/75">
          {pending ? 'Saving…' : message}
        </p>
      </footer>

      {sheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={choosingAssist ? 'Who assisted?' : 'Which player?'}
          className="fixed inset-0 z-50 flex flex-col bg-ink/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-2xl font-extrabold">{choosingAssist ? 'Assist by?' : 'Who?'}</h2>
            <button
              type="button"
              aria-label="Cancel"
              onClick={() => setSheet(null)}
              className="grid size-10 place-items-center rounded-full bg-white/10"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
            <button
              type="button"
              onClick={() =>
                choosingAssist
                  ? finish(sheet.scorer ?? null, null)
                  : sheet.type === 'goal'
                    ? setSheet({ ...sheet, scorer: null })
                    : finish(null, null)
              }
              className="h-16 rounded-2xl bg-white/10 font-bold"
            >
              {choosingAssist ? 'No assist' : 'Unknown'}
            </button>
            {players
              .filter((p) => !choosingAssist || p.id !== sheet.scorer?.id)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    choosingAssist
                      ? finish(sheet.scorer ?? null, p)
                      : sheet.type === 'goal'
                        ? setSheet({ ...sheet, scorer: p })
                        : finish(p, null)
                  }
                  className="flex h-16 items-center gap-2 rounded-2xl bg-white/10 px-3 text-left font-semibold"
                >
                  <span className="font-display text-2xl font-extrabold text-white">
                    {p.jersey_number ?? '–'}
                  </span>
                  <span className="truncate">{p.display_name}</span>
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}
