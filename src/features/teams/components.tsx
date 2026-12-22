'use client'

import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import { ActionForm, Field, FormAlert, SelectField, SubmitButton, SuggestField } from '@/ui/form'
import { searchPeople } from '@/features/notifications/actions'
import { cx } from '@/ui/cx'
import { KitPicker } from './kit-picker'
import {
  addRosterSpot,
  createTeam,
  grantTeamAccess,
  setCaptain,
  updateRosterSpot,
  updateTeam,
} from './actions'

export function TeamFields({
  defaults,
  errors,
}: {
  defaults?: {
    name: string
    short_name: string | null
    city: string | null
    age_group: string | null
    primary_color: string
    secondary_color: string
    kit_pattern: string
  }
  errors?: Partial<Record<string, string[]>>
}) {
  return (
    <>
      <div className="grid grid-cols-[1fr_110px] gap-3">
        <Field
          label="Team name"
          name="name"
          defaultValue={defaults?.name}
          required
          maxLength={60}
          placeholder="Riverside FC"
          errors={errors?.name}
        />
        <Field
          label="Short"
          name="short_name"
          defaultValue={defaults?.short_name ?? ''}
          maxLength={4}
          placeholder="RFC"
          className=""
          errors={errors?.short_name}
        />
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="City" name="city" defaultValue={defaults?.city ?? ''} errors={errors?.city} />
        <Field
          label="Age group"
          name="age_group"
          defaultValue={defaults?.age_group ?? ''}
          placeholder="e.g. U18, Seniors"
          errors={errors?.age_group}
        />
      </div>
      <KitPicker defaults={defaults} />
    </>
  )
}

export function CreateTeamForm({
  orgs,
  defaultOrg,
}: {
  orgs: { id: string; name: string }[]
  defaultOrg?: string
}) {
  const [state, action] = useActionState(createTeam, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      <TeamFields errors={errors} />
      {orgs.length > 0 && (
        <SelectField
          label="Belongs to"
          name="org_id"
          defaultValue={defaultOrg ?? ''}
          hint="Teams without a club get their own small community page."
        >
          <option value="">No club — a standalone community team</option>
          {orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </SelectField>
      )}
      <FormAlert state={state} />
      <p className="text-sm text-ink/65">You can upload your team’s logo on the next page.</p>
      <SubmitButton pendingText="Creating…">Create team & add players →</SubmitButton>
    </ActionForm>
  )
}

export function EditTeamForm({
  team,
}: {
  team: {
    id: string
    name: string
    short_name: string | null
    city: string | null
    age_group: string | null
    primary_color: string
    secondary_color: string
    kit_pattern: string
  }
}) {
  const [state, action] = useActionState(updateTeam, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="team_id" value={team.id} />
      <TeamFields defaults={team} errors={errors} />
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Saving…">
        Save team
      </SubmitButton>
    </ActionForm>
  )
}

export function AddSpotForm({ teamId, takenNumbers }: { teamId: string; takenNumbers: number[] }) {
  const [state, action] = useActionState(addRosterSpot, null)
  const [role, setRole] = useState<'player' | 'coach' | 'staff'>('player')
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state?.ok) formRef.current?.reset()
  }, [state])
  const errors = state && !state.ok ? state.fieldErrors : undefined

  return (
    <ActionForm ref={formRef} action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="team_id" value={teamId} />
      <input type="hidden" name="role" value={role} />
      <div
        role="radiogroup"
        aria-label="Role"
        className="grid grid-cols-3 gap-1 bg-ink/5 p-1 text-sm font-bold"
      >
        {(['player', 'coach', 'staff'] as const).map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={role === r}
            onClick={() => setRole(r)}
            className={cx('py-1.5 capitalize', role === r ? 'bg-ink text-white' : 'text-ink/70')}
          >
            {r}
          </button>
        ))}
      </div>
      <Field label="Full name" name="display_name" required maxLength={60} errors={errors?.display_name} />
      {role === 'player' ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Shirt number"
              name="jersey_number"
              type="number"
              min={0}
              max={99}
              errors={errors?.jersey_number}
              hint={
                takenNumbers.length
                  ? `Taken: ${[...takenNumbers].sort((a, b) => a - b).join(', ')}`
                  : undefined
              }
            />
            <SelectField label="Position" name="position" defaultValue="">
              <option value="">—</option>
              <option value="GK">GK</option>
              <option value="DEF">DEF</option>
              <option value="MID">MID</option>
              <option value="FWD">FWD</option>
            </SelectField>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="is_captain" className="size-5 accent-ink" /> Captain
          </label>
        </>
      ) : (
        <Field
          label="Title"
          name="staff_title"
          maxLength={40}
          placeholder={role === 'coach' ? 'Head Coach' : 'Physio'}
          list="staff-titles"
        />
      )}
      <datalist id="staff-titles">
        {['Head Coach', 'Assistant Coach', 'Goalkeeping Coach', 'Manager', 'Physio', 'Analyst'].map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <p className="text-xs text-ink/65">
        No account needed. They can tap “This is me” on the team page to claim the spot later.
      </p>
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Adding…">
        Add {role}
      </SubmitButton>
    </ActionForm>
  )
}

/** Inline editor on Manage → Players: shirt, position, captain. */
export function RosterSpotEditor({
  spot,
}: {
  spot: {
    id: string
    display_name: string
    jersey_number: number | null
    position: string | null
    is_captain: boolean
  }
}) {
  const [state, action] = useActionState(updateRosterSpot, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const ref = useRef<HTMLDetailsElement>(null)
  // Saved → fold the editor away; the roster row above already shows the new values.
  useEffect(() => {
    if (state?.ok && ref.current) ref.current.open = false
  }, [state])
  return (
    <details ref={ref} className="group">
      <summary
        className="cursor-pointer list-none px-3 py-1.5 text-sm font-semibold hover:bg-ink/5"
        aria-label={`Edit ${spot.display_name}`}
      >
        Edit
      </summary>
      <ActionForm
        action={action}
        className="mt-2 flex flex-col gap-3 rounded-2xl bg-paper p-3"
        aria-label={`Edit ${spot.display_name}`}
      >
        <input type="hidden" name="membership_id" value={spot.id} />
        <div className="grid grid-cols-2 gap-2">
          <Field
            label="Shirt"
            name="jersey_number"
            type="number"
            min={0}
            max={99}
            defaultValue={spot.jersey_number ?? ''}
            errors={errors?.jersey_number}
          />
          <SelectField label="Position" name="position" defaultValue={spot.position ?? ''}>
            <option value="">—</option>
            <option value="GK">GK</option>
            <option value="DEF">DEF</option>
            <option value="MID">MID</option>
            <option value="FWD">FWD</option>
          </SelectField>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            name="is_captain"
            defaultChecked={spot.is_captain}
            className="size-5 accent-ink"
          />
          Captain
        </label>
        {state && !state.ok && <FormAlert state={state} />}
        <SubmitButton size="sm" pendingText="Saving…">
          Save
        </SubmitButton>
      </ActionForm>
    </details>
  )
}

/** Give someone admin or owner rights over the team (and hand over ownership). */
export function TeamAccessForm({ teamId, canGrantOwner }: { teamId: string; canGrantOwner: boolean }) {
  const [state, action] = useActionState(grantTeamAccess, null)
  const [role, setRole] = useState<'admin' | 'owner'>('admin')
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state?.ok) formRef.current?.reset()
  }, [state])
  // The reset puts the select back to its default, so put the state back too.
  const [savedState, setSavedState] = useState(state)
  if (state !== savedState) {
    setSavedState(state)
    if (state?.ok) setRole('admin')
  }
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm ref={formRef} action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="team_id" value={teamId} />
      <SuggestField
        label="Their @handle"
        name="handle"
        search={searchPeople}
        placeholder="Name or @handle"
        hint="They need a Scout account."
        emptyText="Nobody on The Scout matches that."
        errors={errors?.handle}
      />
      <SelectField
        label="Access"
        name="role"
        value={role}
        onChange={(e) => setRole(e.currentTarget.value as 'admin' | 'owner')}
      >
        <option value="admin">Admin: manage roster, results and invites</option>
        {canGrantOwner && <option value="owner">Owner: full control, incl. admins</option>}
      </SelectField>
      {role === 'owner' && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="step_down" className="mt-0.5 size-5 accent-ink" />
          <span>
            <b>Hand over ownership</b>: I stay on as an admin. Leave unticked to share ownership.
          </span>
        </label>
      )}
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Saving…">
        Give access
      </SubmitButton>
    </ActionForm>
  )
}

/** Pick the captain from the current players (after the roster is in). */
export function CaptainPicker({
  players,
}: {
  players: { id: string; display_name: string; jersey_number: number | null; is_captain: boolean }[]
}) {
  const current = players.find((p) => p.is_captain)?.id ?? ''
  const [value, setValue] = useState(current)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <form
      className="mb-3 flex flex-wrap items-end gap-2 rounded-2xl bg-white p-3 ring-1 ring-ink/10"
      onSubmit={(ev) => {
        ev.preventDefault()
        start(async () => {
          const r = await setCaptain(value)
          setMessage(r.ok ? 'Captain saved.' : r.error)
        })
      }}
    >
      <div className="min-w-48 flex-1">
        <SelectField
          label="Captain"
          name="captain"
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
        >
          <option value="" disabled>
            Pick a player…
          </option>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.jersey_number != null ? `#${p.jersey_number} ` : ''}
              {p.display_name}
            </option>
          ))}
        </SelectField>
      </div>
      <button
        type="submit"
        disabled={pending || !value || value === current}
        className="h-12 bg-ink px-5 text-sm font-bold text-white disabled:opacity-40"
      >
        {pending ? 'Saving…' : 'Set captain'}
      </button>
      {message && (
        <p role="status" className="w-full text-sm text-ink/70">
          {message}
        </p>
      )}
    </form>
  )
}
