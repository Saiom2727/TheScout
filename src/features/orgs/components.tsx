'use client'

import { useActionState } from 'react'
import {
  ActionForm,
  ColorPicker,
  Field,
  FormAlert,
  SelectField,
  SubmitButton,
  TextAreaField,
  SuggestField,
} from '@/ui/form'
import { searchPeople } from '@/features/notifications/actions'
import { createOrganization, setOrgMember, updateOrganization } from './actions'

const KINDS = [
  ['club', 'Club'],
  ['college', 'College / University'],
  ['academy', 'Academy'],
  ['community', 'Community team'],
  ['league_operator', 'League organiser'],
  ['sponsor', 'Sponsor'],
] as const

export function CreateOrgForm() {
  const [state, action] = useActionState(createOrganization, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      <Field label="Name" name="name" required maxLength={60} errors={errors?.name} />
      <Field
        label="Handle"
        name="handle"
        required
        autoCapitalize="none"
        spellCheck={false}
        hint="e.g. riverside_fc"
        errors={errors?.handle}
      />
      <SelectField label="Type" name="kind" defaultValue="club">
        {KINDS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </SelectField>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="City" name="city" errors={errors?.city} />
        <Field label="Country" name="country" errors={errors?.country} />
      </div>
      <TextAreaField label="About" name="bio" maxLength={300} errors={errors?.bio} />
      <ColorPicker name="primary_color" label="Club colour" />
      <FormAlert state={state} />
      <SubmitButton pendingText="Creating…">Create organisation</SubmitButton>
    </ActionForm>
  )
}

export function EditOrgForm({
  org,
}: {
  org: {
    id: string
    actorId: string
    name: string
    bio: string | null
    city: string | null
    country: string | null
    founded_year: number | null
    primary_color: string
  }
}) {
  const [state, action] = useActionState(updateOrganization, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="org_id" value={org.id} />
      <input type="hidden" name="actor_id" value={org.actorId} />
      <Field label="Name" name="name" defaultValue={org.name} required errors={errors?.name} />
      <TextAreaField
        label="About"
        name="bio"
        defaultValue={org.bio ?? ''}
        maxLength={300}
        errors={errors?.bio}
      />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Field label="City" name="city" defaultValue={org.city ?? ''} />
        <Field label="Country" name="country" defaultValue={org.country ?? ''} />
        <Field
          label="Founded"
          name="founded_year"
          type="number"
          min={1800}
          max={2100}
          defaultValue={org.founded_year ?? ''}
          errors={errors?.founded_year}
        />
      </div>
      <ColorPicker name="primary_color" label="Club colour" defaultValue={org.primary_color} />
      <FormAlert state={state} />
      <SubmitButton pendingText="Saving…">Save</SubmitButton>
    </ActionForm>
  )
}

export function AddMemberForm({ orgId, canAddOwners }: { orgId: string; canAddOwners: boolean }) {
  const [state, action] = useActionState(setOrgMember, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="org_id" value={orgId} />
      <SuggestField
        label="Their handle"
        name="handle"
        search={searchPeople}
        placeholder="Name or @handle"
        emptyText="Nobody on The Scout matches that."
        errors={errors?.handle}
      />
      <SelectField
        label="Role"
        name="role"
        defaultValue="admin"
        hint="Admins manage everything; managers run teams; editors post; scorekeepers log matches."
      >
        {canAddOwners && <option value="owner">Owner</option>}
        <option value="admin">Admin</option>
        <option value="manager">Manager</option>
        <option value="editor">Editor</option>
        <option value="scorekeeper">Scorekeeper</option>
      </SelectField>
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Adding…">
        Add / change role
      </SubmitButton>
    </ActionForm>
  )
}
