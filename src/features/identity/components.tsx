'use client'

import { useActionState, useOptimistic, useTransition } from 'react'
import {
  ActionForm,
  ColorPicker,
  Field,
  FormAlert,
  SelectField,
  SubmitButton,
  TextAreaField,
} from '@/ui/form'
import { buttonClasses } from '@/ui/button'
import { completeOnboarding, setFollow, updateProfile } from './actions'

const ROLE_OPTIONS = [
  { value: 'player', label: 'Player', hint: 'I play' },
  { value: 'coach', label: 'Coach', hint: 'I coach or manage' },
  { value: 'referee', label: 'Referee', hint: 'I officiate' },
  { value: 'scout', label: 'Scout', hint: 'I look for talent' },
  { value: 'fan', label: 'Fan', hint: 'I follow the game' },
]

function RolePicker({ defaultRoles, errors }: { defaultRoles: string[]; errors?: string[] }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-ink/65">
        What do you do? <span className="normal-case tracking-normal">(pick all that apply)</span>
      </legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ROLE_OPTIONS.map((r) => (
          <label key={r.value} className="cursor-pointer">
            <input
              type="checkbox"
              name="roles"
              value={r.value}
              defaultChecked={defaultRoles.includes(r.value)}
              className="peer sr-only"
            />
            <span className="flex h-full flex-col rounded-2xl border-2 border-ink/10 bg-white p-3 transition-colors peer-checked:border-ink peer-checked:bg-volt/40 peer-focus-visible:ring-4 peer-focus-visible:ring-volt hover:border-ink/30">
              <span className="font-display text-lg font-extrabold uppercase">{r.label}</span>
              <span className="text-xs text-ink/65">{r.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {errors?.length ? <p className="mt-1.5 text-xs font-semibold text-live">{errors[0]}</p> : null}
    </fieldset>
  )
}

function PositionSelect({ defaultValue }: { defaultValue?: string | null }) {
  return (
    <SelectField label="Main position (players)" name="position" defaultValue={defaultValue ?? ''}>
      <option value="">—</option>
      <option value="GK">Goalkeeper</option>
      <option value="DEF">Defender</option>
      <option value="MID">Midfielder</option>
      <option value="FWD">Forward</option>
    </SelectField>
  )
}

export function OnboardingForm({
  next,
  suggestedHandle,
  maxDob,
}: {
  next?: string
  suggestedHandle: string
  maxDob: string
}) {
  const [state, action] = useActionState(completeOnboarding, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-6" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <Field
        label="Your name"
        name="display_name"
        autoComplete="name"
        required
        maxLength={60}
        errors={errors?.display_name}
      />
      <Field
        label="Handle"
        name="handle"
        defaultValue={suggestedHandle}
        required
        autoCapitalize="none"
        spellCheck={false}
        hint="Your @name: 3–30 letters, numbers, _ or ."
        errors={errors?.handle}
      />
      <RolePicker defaultRoles={['player']} errors={errors?.roles} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field
          label="Date of birth"
          name="date_of_birth"
          type="date"
          max={maxDob}
          required
          hint="Private. Used for age-appropriate safety settings."
          errors={errors?.date_of_birth}
        />
        <PositionSelect />
        <Field label="City" name="city" autoComplete="address-level2" errors={errors?.city} />
        <Field label="Country" name="country" autoComplete="country-name" errors={errors?.country} />
      </div>
      <FormAlert state={state} />
      <SubmitButton pendingText="Setting up…">Let’s go</SubmitButton>
    </ActionForm>
  )
}

export function ProfileForm({
  defaults,
}: {
  defaults: {
    display_name: string
    bio: string | null
    avatar_color: string
    roles: string[]
    position: string | null
    city: string | null
    country: string | null
  }
}) {
  const [state, action] = useActionState(updateProfile, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-6" noValidate>
      <Field
        label="Name"
        name="display_name"
        defaultValue={defaults.display_name}
        required
        maxLength={60}
        errors={errors?.display_name}
      />
      <TextAreaField
        label="Bio"
        name="bio"
        defaultValue={defaults.bio ?? ''}
        maxLength={300}
        errors={errors?.bio}
      />
      <RolePicker defaultRoles={defaults.roles} errors={errors?.roles} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <PositionSelect defaultValue={defaults.position} />
        <ColorPicker name="avatar_color" label="Avatar colour" defaultValue={defaults.avatar_color} />
        <Field label="City" name="city" defaultValue={defaults.city ?? ''} errors={errors?.city} />
        <Field
          label="Country"
          name="country"
          defaultValue={defaults.country ?? ''}
          errors={errors?.country}
        />
      </div>
      <FormAlert state={state} />
      <SubmitButton pendingText="Saving…">Save profile</SubmitButton>
    </ActionForm>
  )
}

export function FollowButton({
  actorId,
  following,
  signedIn,
}: {
  actorId: string
  following: boolean
  signedIn: boolean
}) {
  const [optimistic, setOptimistic] = useOptimistic(following)
  const [, start] = useTransition()
  if (!signedIn) {
    return (
      <a href="/log-in" className={buttonClasses('volt', 'sm')}>
        Follow
      </a>
    )
  }
  return (
    <button
      type="button"
      aria-pressed={optimistic}
      className={buttonClasses(optimistic ? 'secondary' : 'volt', 'sm')}
      onClick={() =>
        start(async () => {
          setOptimistic(!optimistic)
          await setFollow(actorId, !optimistic)
        })
      }
    >
      {optimistic ? 'Following' : 'Follow'}
    </button>
  )
}
