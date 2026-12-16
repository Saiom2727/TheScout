'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { uuid } from '@/lib/uuid'
import { ActionForm, Field, FormAlert, SelectField, SubmitButton } from '@/ui/form'
import { cx } from '@/ui/cx'
import {
  disputeFriendly,
  inviteTeamToEdition,
  inviteToTeam,
  logFriendly,
  markNotificationsRead,
  searchPeople,
  searchTeams,
} from './actions'

/** Header bell: unread count, bumped live by Realtime inserts. */
export function NotificationBell({ initial, meId }: { initial: number; meId: string }) {
  const [count, setCount] = useState(initial)
  const router = useRouter()
  useEffect(() => {
    const supabase = createClient()
    let channel: ReturnType<typeof supabase.channel> | null = null
    let cancelled = false
    void (async () => {
      const { data } = await supabase.auth.getSession()
      if (cancelled) return
      if (data.session) await supabase.realtime.setAuth(data.session.access_token)
      channel = supabase
        .channel(`notifications-${meId}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'v2', table: 'notifications', filter: `recipient_id=eq.${meId}` },
          () => {
            setCount((c) => c + 1)
            router.refresh()
          },
        )
        .subscribe()
    })()
    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [meId, router])
  return (
    <Link
      href="/notifications"
      aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
      className="relative grid size-9 place-items-center rounded-full text-ink/75 hover:bg-ink/5 hover:text-ink"
    >
      <Bell className="size-5" aria-hidden />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-live px-1 text-[11px] font-bold text-white">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  )
}

/** Marks everything read once the inbox has been shown. */
export function MarkReadOnView({ unread }: { unread: number }) {
  const done = useRef(false)
  useEffect(() => {
    if (unread > 0 && !done.current) {
      done.current = true
      void markNotificationsRead()
    }
  }, [unread])
  return null
}

/** Text field with search-as-you-type suggestions (native datalist). */
function SearchField({
  label,
  name,
  search,
  errors,
  hint,
  placeholder,
}: {
  label: string
  name: string
  search: (q: string) => Promise<{ value: string; label: string }[]>
  errors?: string[]
  hint?: string
  placeholder?: string
}) {
  const listId = useId()
  const [options, setOptions] = useState<{ value: string; label: string }[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  return (
    <>
      <Field
        label={label}
        name={name}
        list={listId}
        autoComplete="off"
        placeholder={placeholder}
        hint={hint}
        errors={errors}
        onChange={(e) => {
          const q = e.currentTarget.value
          if (timer.current) clearTimeout(timer.current)
          timer.current = setTimeout(() => void search(q).then(setOptions), 200)
        }}
      />
      <datalist id={listId}>
        {options.map((o) => (
          <option key={o.value} value={o.value} label={o.label} />
        ))}
      </datalist>
    </>
  )
}

export function InviteToTeamForm({ teamId }: { teamId: string }) {
  const [state, action] = useActionState(inviteToTeam, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const [role, setRole] = useState('player')
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <input type="hidden" name="team_id" value={teamId} />
      <SearchField
        label="Player @handle"
        name="handle"
        search={searchPeople}
        placeholder="@handle"
        hint="They’ll get an invite to accept."
        errors={errors?.handle}
      />
      <div className="grid grid-cols-[1fr_100px] gap-3">
        <SelectField label="Role" name="role" value={role} onChange={(e) => setRole(e.currentTarget.value)}>
          <option value="player">Player</option>
          <option value="coach">Coach</option>
          <option value="staff">Staff</option>
        </SelectField>
        {role === 'player' && (
          <Field label="Shirt" name="jersey_number" type="number" min={0} max={99} inputMode="numeric" />
        )}
      </div>
      {role === 'player' && (
        <div className="grid grid-cols-2 items-end gap-3">
          <SelectField label="Position" name="position" defaultValue="">
            <option value="">—</option>
            <option value="GK">GK</option>
            <option value="DEF">DEF</option>
            <option value="MID">MID</option>
            <option value="FWD">FWD</option>
          </SelectField>
          <label className="flex h-12 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="is_captain" className="size-5 accent-ink" /> Captain
          </label>
        </div>
      )}
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Sending…">
        Send invite
      </SubmitButton>
    </ActionForm>
  )
}

export function InviteTeamToEditionForm({
  editionId,
  usesGroups,
}: {
  editionId: string
  usesGroups: boolean
}) {
  const [state, action] = useActionState(inviteTeamToEdition, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <input type="hidden" name="edition_id" value={editionId} />
      <SearchField
        label="Team on The Scout"
        name="team"
        search={searchTeams}
        placeholder="Start typing a team name"
        hint="Their admins accept or decline."
        errors={errors?.team}
      />
      {usesGroups && (
        <Field
          label="Group"
          name="group_label"
          required
          maxLength={4}
          placeholder="A"
          className="uppercase"
        />
      )}
      <FormAlert state={state} />
      <SubmitButton size="md" variant="ghost" pendingText="Sending…">
        Invite team
      </SubmitButton>
    </ActionForm>
  )
}

export function LogFriendlyForm({
  myTeams,
  today,
}: {
  myTeams: { id: string; name: string }[]
  today: string
}) {
  const [state, action] = useActionState(logFriendly, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const [onScout, setOnScout] = useState(true)
  const tzRef = useRef<HTMLInputElement>(null)
  // One id per form: a double tap or a retry saves the friendly once.
  const requestRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (tzRef.current) tzRef.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    if (requestRef.current) requestRef.current.value = uuid()
  }, [])
  return (
    <ActionForm action={action} className="flex flex-col gap-6">
      <input ref={tzRef} type="hidden" name="timezone" defaultValue="UTC" />
      <input ref={requestRef} type="hidden" name="request_id" defaultValue="" />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-display text-lg font-extrabold uppercase">1 · Your team</legend>
        <SelectField label="Your team" name="my_team" errors={errors?.my_team}>
          {myTeams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </SelectField>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-display text-lg font-extrabold uppercase">2 · Opponent</legend>
        <div className="flex gap-2" role="radiogroup" aria-label="Is the opponent on The Scout?">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              role="radio"
              aria-checked={onScout === v}
              onClick={() => setOnScout(v)}
              className={cx(
                'rounded-full px-4 py-2 text-sm font-bold',
                onScout === v ? 'bg-ink text-white' : 'bg-ink/5 text-ink/75',
              )}
            >
              {v ? 'On The Scout' : 'Not on The Scout'}
            </button>
          ))}
        </div>
        {onScout ? (
          <SearchField
            label="Opponent team"
            name="opponent_slug"
            search={searchTeams}
            placeholder="Start typing a team name"
            hint="Their admins will be asked to confirm the score."
            errors={errors?.opponent_slug}
          />
        ) : (
          <Field
            label="Opponent name"
            name="opponent_name"
            maxLength={60}
            placeholder="Sunday Ballers"
            hint="Stays Pending until they join and confirm."
            errors={errors?.opponent_name}
          />
        )}
        {onScout && errors?.opponent_name && (
          <p className="text-xs font-semibold text-live">{errors.opponent_name[0]}</p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-display text-lg font-extrabold uppercase">3 · When & where</legend>
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Date"
            name="played_on"
            type="date"
            max={today}
            defaultValue={today}
            errors={errors?.played_on}
          />
          <SelectField label="You were" name="side">
            <option value="home">Home</option>
            <option value="away">Away</option>
          </SelectField>
        </div>
        <Field label="Venue (optional)" name="venue" maxLength={120} placeholder="Gachibowli turf" />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-display text-lg font-extrabold uppercase">4 · Final score</legend>
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Your goals"
            name="my_score"
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            required
            errors={errors?.my_score}
          />
          <Field
            label="Their goals"
            name="their_score"
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            required
            errors={errors?.their_score}
          />
        </div>
      </fieldset>

      <p className="text-sm text-ink/65">
        5 · After saving you can add scorers and cards on the match page. The result shows as <b>Pending</b>{' '}
        until the other team confirms it.
      </p>
      <FormAlert state={state} />
      <SubmitButton pendingText="Saving…">Log result</SubmitButton>
    </ActionForm>
  )
}

export function DisputeForm({ matchId }: { matchId: string }) {
  const [state, action] = useActionState(disputeFriendly, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      <input type="hidden" name="match_id" value={matchId} />
      <Field
        label="What’s wrong?"
        name="reason"
        maxLength={280}
        placeholder="It finished 2–1 to us"
        errors={errors?.reason}
      />
      <FormAlert state={state} />
      <SubmitButton size="md" variant="ghost" pendingText="Sending…">
        Dispute result
      </SubmitButton>
    </ActionForm>
  )
}
