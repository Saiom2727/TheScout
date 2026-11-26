'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { ActionForm, ColorPicker, Field, FormAlert, SelectField, SubmitButton } from '@/ui/form'
import { cx } from '@/ui/cx'
import { addRosterSpot, createTeam, updateTeam } from './actions'

export function TeamFields({
  defaults,
}: {
  defaults?: {
    name: string
    short_name: string | null
    city: string | null
    age_group: string | null
    primary_color: string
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
        />
        <Field
          label="Short"
          name="short_name"
          defaultValue={defaults?.short_name ?? ''}
          maxLength={4}
          placeholder="RFC"
          className="uppercase"
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="City" name="city" defaultValue={defaults?.city ?? ''} />
        <Field
          label="Age group"
          name="age_group"
          defaultValue={defaults?.age_group ?? ''}
          placeholder="e.g. U18, Seniors"
        />
      </div>
      <ColorPicker name="primary_color" label="Team colour" defaultValue={defaults?.primary_color} />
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
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      <TeamFields />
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
  }
}) {
  const [state, action] = useActionState(updateTeam, null)
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="team_id" value={team.id} />
      <TeamFields defaults={team} />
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
        className="grid grid-cols-3 gap-1 rounded-full bg-ink/5 p-1 text-sm font-bold"
      >
        {(['player', 'coach', 'staff'] as const).map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={role === r}
            onClick={() => setRole(r)}
            className={cx('rounded-full py-1.5 capitalize', role === r ? 'bg-ink text-white' : 'text-ink/70')}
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
