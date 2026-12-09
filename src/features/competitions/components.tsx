'use client'

import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import type { TeamLite } from '@/lib/sports/types'
import { ActionButton } from '@/ui/client'
import { buttonClasses } from '@/ui/button'
import { cx } from '@/ui/cx'
import {
  ActionForm,
  ColorPicker,
  Field,
  FormAlert,
  SelectField,
  SubmitButton,
  TextAreaField,
  TimezoneField,
} from '@/ui/form'
import {
  addEntry,
  addFixture,
  concludeEdition,
  createCompetition,
  deleteEdition,
  drawGroups,
  generateFixtures,
  generateKnockoutStage,
  joinByInvite,
  setEntryGroup,
  setInviteLink,
  setStaff,
  updateEdition,
} from './actions'

const FORMATS = [
  { value: 'league', label: 'League', hint: 'Everyone plays everyone. Table decides.' },
  { value: 'groups', label: 'Groups', hint: 'Group tables, then knockouts.' },
  { value: 'knockout', label: 'Knockout', hint: 'Lose and you’re out.' },
]

function useResetOnOk(state: { ok: boolean } | null) {
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state?.ok) ref.current?.reset()
  }, [state])
  return ref
}

export function CreateCompetitionForm({ orgs }: { orgs: { id: string; name: string }[] }) {
  const [state, action] = useActionState(createCompetition, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-6" noValidate>
      <TimezoneField />
      <div className="grid grid-cols-[1fr_120px] gap-3">
        <Field
          label="Competition name"
          name="name"
          required
          minLength={3}
          maxLength={80}
          placeholder="Sunday Super League"
          errors={errors?.name}
        />
        <Field
          label="Season"
          name="season_label"
          required
          defaultValue={String(new Date().getFullYear())}
          errors={errors?.season_label}
        />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-ink/65">Format</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {FORMATS.map((f, i) => (
            <label key={f.value} className="cursor-pointer">
              <input
                type="radio"
                name="format"
                value={f.value}
                defaultChecked={i === 0}
                className="peer sr-only"
              />
              <span className="block h-full rounded-2xl border-2 border-ink/10 bg-white p-4 transition-colors peer-checked:border-ink peer-checked:bg-volt/40 peer-focus-visible:ring-4 peer-focus-visible:ring-volt hover:border-ink/30">
                <span className="block font-display text-lg font-extrabold uppercase">{f.label}</span>
                <span className="text-xs text-ink/65">{f.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Starts" name="starts_on" type="date" errors={errors?.starts_on} />
        <Field label="Ends" name="ends_on" type="date" errors={errors?.ends_on} />
      </div>
      <Field label="Location" name="location" placeholder="City or venue" errors={errors?.location} />
      <TextAreaField
        label="About"
        name="description"
        placeholder="Rules, prizes, who can enter…"
        errors={errors?.description}
      />
      {orgs.length > 0 && (
        <SelectField label="Run by" name="org_id" defaultValue="">
          <option value="">Me</option>
          {orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </SelectField>
      )}
      <ColorPicker name="primary_color" label="Accent colour" />
      <FormAlert state={state} />
      <SubmitButton pendingText="Creating…">Create & add teams →</SubmitButton>
    </ActionForm>
  )
}

export function EntryForm({
  editionId,
  myTeams,
  usesGroups,
}: {
  editionId: string
  myTeams: TeamLite[]
  usesGroups: boolean
}) {
  const [state, action] = useActionState(addEntry, null)
  const [mode, setMode] = useState<'new' | 'mine'>(myTeams.length ? 'mine' : 'new')
  const formRef = useResetOnOk(state)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm ref={formRef} action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="edition_id" value={editionId} />
      {myTeams.length > 0 && (
        <div
          role="radiogroup"
          aria-label="Team source"
          className="grid grid-cols-2 gap-1 rounded-full bg-ink/5 p-1 text-sm font-bold"
        >
          {(['mine', 'new'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={cx('rounded-full py-1.5', mode === m ? 'bg-ink text-white' : 'text-ink/70')}
            >
              {m === 'mine' ? 'My teams' : 'New team'}
            </button>
          ))}
        </div>
      )}
      {mode === 'mine' ? (
        <SelectField label="Team" name="team_id" required>
          {myTeams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </SelectField>
      ) : (
        <>
          <div className="grid grid-cols-[1fr_90px] gap-3">
            <Field
              label="Team name"
              name="new_name"
              required
              maxLength={60}
              placeholder="Riverside FC"
              errors={errors?.new_name}
            />
            <Field label="Short" name="new_short" maxLength={4} placeholder="RFC" className="uppercase" />
          </div>
          <ColorPicker name="new_color" label="Team colour" />
        </>
      )}
      {usesGroups && (
        <Field
          label="Group"
          name="group_label"
          required
          maxLength={4}
          placeholder="A"
          className="uppercase"
          errors={errors?.group_label}
        />
      )}
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Adding…">
        Enter team
      </SubmitButton>
    </ActionForm>
  )
}

export function GenerateFixturesForm({ editionId, timezone }: { editionId: string; timezone: string }) {
  const [state, action] = useActionState(generateFixtures, null)
  return (
    <ActionForm action={action} className="flex flex-col gap-4 rounded-3xl bg-ink p-5 text-white">
      <div>
        <h3 className="font-display text-xl font-extrabold uppercase text-volt">Auto-schedule</h3>
        <p className="text-sm text-white/75">
          Every team plays every other team (within its group). Home games are balanced.
        </p>
      </div>
      <input type="hidden" name="edition_id" value={editionId} />
      <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-widest text-white/75">
        First kick-off ({timezone})
        <input
          name="first_kickoff"
          type="datetime-local"
          className="h-12 rounded-xl border-2 border-white/20 bg-white px-4 text-base font-medium normal-case tracking-normal text-ink"
        />
      </label>
      <div className="grid grid-cols-2 items-end gap-3">
        <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-widest text-white/75">
          Days between rounds
          <input
            name="days_between"
            type="number"
            min={0}
            max={60}
            defaultValue={7}
            className="h-12 rounded-xl bg-white px-4 text-base text-ink"
          />
        </label>
        <label className="flex h-12 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="double_round" className="size-5 accent-volt" /> Home & away
        </label>
      </div>
      {state && !state.ok ? (
        <p role="alert" className="rounded-xl bg-white px-4 py-3 text-sm font-semibold text-live">
          {state.error}
        </p>
      ) : (
        <FormAlert state={state} />
      )}
      <SubmitButton variant="volt" size="md" pendingText="Scheduling…">
        Generate fixtures
      </SubmitButton>
    </ActionForm>
  )
}

export function FixtureForm({
  editionId,
  teams,
  timezone,
}: {
  editionId: string
  teams: TeamLite[]
  timezone: string
}) {
  const [state, action] = useActionState(addFixture, null)
  const formRef = useResetOnOk(state)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm ref={formRef} action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="edition_id" value={editionId} />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Home" name="home_team_id" defaultValue="" errors={errors?.home_team_id}>
          <option value="" disabled>
            Pick…
          </option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Away" name="away_team_id" defaultValue="" errors={errors?.away_team_id}>
          <option value="" disabled>
            Pick…
          </option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </SelectField>
      </div>
      <Field label={`Kick-off (${timezone})`} name="kickoff_local" type="datetime-local" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Round" name="round_label" list="round-names" placeholder="Final" />
        <Field label="Venue" name="venue" placeholder="Pitch 1" />
      </div>
      <datalist id="round-names">
        {['Round of 16', 'Quarter-final', 'Semi-final', 'Third place', 'Final'].map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Adding…">
        Add fixture
      </SubmitButton>
    </ActionForm>
  )
}

export function StaffForm({ editionId }: { editionId: string }) {
  const [state, action] = useActionState(setStaff, null)
  const formRef = useResetOnOk(state)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm ref={formRef} action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="edition_id" value={editionId} />
      <Field
        label="Their handle"
        name="handle"
        placeholder="e.g. kai"
        autoCapitalize="none"
        errors={errors?.handle}
      />
      <SelectField
        label="Role"
        name="role"
        defaultValue="scorekeeper"
        hint="Scorekeepers log results; organisers can change everything."
      >
        <option value="scorekeeper">Scorekeeper</option>
        <option value="organizer">Co-organiser</option>
      </SelectField>
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Adding…">
        Add
      </SubmitButton>
    </ActionForm>
  )
}

export function EditionSettingsForm({
  edition,
}: {
  edition: {
    id: string
    season_label: string
    starts_on: string | null
    ends_on: string | null
    timezone: string
    location: string | null
    description: string | null
    primary_color: string
    points_win: number
    points_draw: number
    points_loss: number
    match_minutes: number
  }
}) {
  const [state, action] = useActionState(updateEdition, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="edition_id" value={edition.id} />
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Season" name="season_label" defaultValue={edition.season_label} />
        <Field label="Starts" name="starts_on" type="date" defaultValue={edition.starts_on ?? ''} />
        <Field
          label="Ends"
          name="ends_on"
          type="date"
          defaultValue={edition.ends_on ?? ''}
          errors={errors?.ends_on}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Location" name="location" defaultValue={edition.location ?? ''} />
        <Field
          label="Timezone"
          name="timezone"
          defaultValue={edition.timezone}
          hint="IANA name, e.g. Asia/Kolkata"
          errors={errors?.timezone}
        />
      </div>
      <TextAreaField label="About" name="description" defaultValue={edition.description ?? ''} />
      <fieldset>
        <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-ink/65">
          Points & match length
        </legend>
        <div className="grid grid-cols-4 gap-3">
          <Field
            label="Win"
            name="points_win"
            type="number"
            min={0}
            max={10}
            defaultValue={edition.points_win}
          />
          <Field
            label="Draw"
            name="points_draw"
            type="number"
            min={0}
            max={10}
            defaultValue={edition.points_draw}
          />
          <Field
            label="Loss"
            name="points_loss"
            type="number"
            min={0}
            max={10}
            defaultValue={edition.points_loss}
          />
          <Field
            label="Minutes"
            name="match_minutes"
            type="number"
            min={10}
            max={150}
            defaultValue={edition.match_minutes}
          />
        </div>
      </fieldset>
      <ColorPicker name="primary_color" label="Accent colour" defaultValue={edition.primary_color} />
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Saving…">
        Save settings
      </SubmitButton>
    </ActionForm>
  )
}

export function DeleteEditionButton({ editionId, name }: { editionId: string; name: string }) {
  return (
    <ActionButton
      action={deleteEdition.bind(null, editionId)}
      confirm={`Delete “${name}” and all its matches? Teams and players are kept. This can’t be undone.`}
      className={buttonClasses('danger', 'sm')}
    >
      Delete competition
    </ActionButton>
  )
}

/** Inline group editor in the Manage team list (group-stage competitions). */
export function EntryGroupEditor({
  editionId,
  teamId,
  teamName,
  current,
}: {
  editionId: string
  teamId: string
  teamName: string
  current: string | null
}) {
  const [value, setValue] = useState(current ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const dirty = value.trim().toUpperCase() !== (current ?? '')
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(ev) => {
        ev.preventDefault()
        start(async () => {
          const r = await setEntryGroup(editionId, teamId, value)
          setError(r.ok ? null : r.error)
        })
      }}
    >
      <label className="text-xs font-semibold text-ink/65" htmlFor={`grp-${teamId}`}>
        Group
      </label>
      <input
        id={`grp-${teamId}`}
        aria-label={`Group for ${teamName}`}
        value={value}
        onChange={(ev) => setValue(ev.target.value)}
        maxLength={4}
        placeholder="—"
        className={cx(
          'w-12 rounded-lg bg-paper px-2 py-1 text-center text-sm font-bold uppercase ring-1',
          current ? 'ring-ink/10' : 'ring-live',
        )}
      />
      {dirty && (
        <button
          type="submit"
          disabled={pending}
          aria-label={`Save group for ${teamName}`}
          className="rounded-full bg-ink px-2.5 py-1 text-xs font-bold text-white"
        >
          {pending ? '…' : 'Save'}
        </button>
      )}
      {error && (
        <span role="alert" className="text-xs text-live">
          {error}
        </span>
      )}
    </form>
  )
}

/** Run a server action from a button and show its message. */
function useRun() {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) =>
    start(async () => {
      const r = await fn()
      setMsg(
        r.ok
          ? r.message
            ? { ok: true, text: r.message }
            : null
          : { ok: false, text: r.error ?? 'Something went wrong.' },
      )
    })
  const note = msg && (
    <p
      role={msg.ok ? 'status' : 'alert'}
      className={cx('text-sm font-semibold', msg.ok ? 'text-success' : 'text-live')}
    >
      {msg.text}
    </p>
  )
  return { pending, run, note }
}

/** Organisers: shareable link that lets any team (on The Scout or new) enter. */
export function InviteLinkPanel({ editionId, url }: { editionId: string; url: string | null }) {
  const { pending, run, note } = useRun()
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink/70">
        Anyone who runs a team can enter it with this link. Teams not on The Scout yet sign up and create
        their team on the way.
      </p>
      {url ? (
        <>
          <div className="flex gap-2">
            <input
              readOnly
              value={url}
              aria-label="Invite link"
              onFocus={(e) => e.currentTarget.select()}
              className="h-11 min-w-0 flex-1 rounded-xl bg-paper px-3 text-sm"
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                } catch {
                  /* clipboard blocked: the field can still be selected */
                }
              }}
              className="h-11 rounded-full bg-ink px-4 text-sm font-bold text-white"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (window.confirm('Make a new link? The old one stops working.'))
                  run(() => setInviteLink(editionId, true))
              }}
              className="rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-ink/5"
            >
              New link
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => setInviteLink(editionId, false))}
              className="rounded-full px-3 py-1.5 text-sm font-semibold text-live hover:bg-live/10"
            >
              Turn off
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => setInviteLink(editionId, true))}
          className="self-start rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white"
        >
          Create invite link
        </button>
      )}
      {note}
    </div>
  )
}

/** Randomly split entered teams into groups (before fixtures exist). */
export function DrawGroupsForm({ editionId, teamCount }: { editionId: string; teamCount: number }) {
  const max = Math.min(8, Math.floor(teamCount / 2))
  const [count, setCount] = useState(Math.min(2, max))
  const { pending, run, note } = useRun()
  if (max < 2) return null
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-white p-5 ring-1 ring-ink/5">
      <h3 className="font-display text-xl font-extrabold uppercase">Draw groups</h3>
      <p className="text-sm text-ink/70">
        Splits the teams into groups at random. You can still move any team afterwards with its Group box.
      </p>
      <div className="flex items-end gap-2">
        <div className="w-32">
          <SelectField
            label="Groups"
            name="group_count"
            value={String(count)}
            onChange={(e) => setCount(Number(e.currentTarget.value))}
          >
            {Array.from({ length: max - 1 }, (_, i) => i + 2).map((n) => (
              <option key={n} value={n}>
                {n} groups
              </option>
            ))}
          </SelectField>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (window.confirm(`Draw ${teamCount} teams into ${count} groups? Current groups are replaced.`))
              run(() => drawGroups(editionId, count))
          }}
          className="h-12 rounded-full bg-ink px-5 text-sm font-bold text-white"
        >
          {pending ? 'Drawing…' : 'Draw groups'}
        </button>
      </div>
      {note}
    </div>
  )
}

/** Group stage done → create the knockout bracket from the tables. */
export function KnockoutStageForm({ editionId, groupCount }: { editionId: string; groupCount: number }) {
  const [perGroup, setPerGroup] = useState(2)
  const { pending, run, note } = useRun()
  const teams = perGroup * groupCount
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-ink p-5 text-white">
      <h3 className="font-display text-xl font-extrabold uppercase text-volt">Knockout stage</h3>
      <p className="text-sm text-white/75">
        Takes the top teams from each group table into a bracket. Group winners meet runners-up from another
        group; later rounds appear as results come in.
      </p>
      <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-widest text-white/75">
        Teams through per group
        <select
          value={perGroup}
          onChange={(e) => setPerGroup(Number(e.currentTarget.value))}
          className="h-12 rounded-xl bg-white px-4 text-base font-medium normal-case tracking-normal text-ink"
        >
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              Top {n} ({n * groupCount} teams)
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (window.confirm(`Create the knockout stage with ${teams} teams?`))
            run(() => generateKnockoutStage(editionId, perGroup))
        }}
        className="rounded-full bg-volt px-5 py-3 font-display font-bold uppercase text-ink"
      >
        {pending ? 'Creating…' : 'Create knockout stage'}
      </button>
      {note && <div className="rounded-xl bg-white px-3 py-2">{note}</div>}
    </div>
  )
}

/** Organisers: end the tournament and name the champion. */
export function ConcludeForm({
  editionId,
  teams,
  suggested,
}: {
  editionId: string
  teams: TeamLite[]
  suggested: string | null
}) {
  const [state, action] = useActionState(concludeEdition, null)
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <input type="hidden" name="edition_id" value={editionId} />
      <SelectField
        label="Champion"
        name="champion_team_id"
        defaultValue={suggested ?? ''}
        hint={suggested ? 'Filled in from the results. Change it if needed.' : undefined}
      >
        <option value="">No champion</option>
        {teams.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </SelectField>
      <FormAlert state={state} />
      <SubmitButton size="md" pendingText="Concluding…">
        Conclude tournament
      </SubmitButton>
    </ActionForm>
  )
}

/** Join page: enter one of your teams, or create one. */
export function JoinTournamentForm({ code, myTeams }: { code: string; myTeams: TeamLite[] }) {
  const [state, action] = useActionState(joinByInvite, null)
  const [mode, setMode] = useState<'mine' | 'new'>(myTeams.length ? 'mine' : 'new')
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <ActionForm action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="code" value={code} />
      {myTeams.length > 0 && (
        <div
          role="radiogroup"
          aria-label="Which team"
          className="grid grid-cols-2 gap-1 rounded-full bg-ink/5 p-1 text-sm font-bold"
        >
          {(['mine', 'new'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={cx('rounded-full py-1.5', mode === m ? 'bg-ink text-white' : 'text-ink/70')}
            >
              {m === 'mine' ? 'My team' : 'New team'}
            </button>
          ))}
        </div>
      )}
      {mode === 'mine' ? (
        <SelectField label="Team" name="team_id" required>
          {myTeams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </SelectField>
      ) : (
        <>
          <div className="grid grid-cols-[1fr_90px] gap-3">
            <Field
              label="Team name"
              name="new_name"
              required
              maxLength={60}
              placeholder="Riverside FC"
              errors={errors?.new_name}
            />
            <Field label="Short" name="new_short" maxLength={4} placeholder="RFC" className="uppercase" />
          </div>
          <ColorPicker name="new_color" label="Team colour" />
        </>
      )}
      <FormAlert state={state} />
      <SubmitButton pendingText="Joining…">Enter the tournament</SubmitButton>
    </ActionForm>
  )
}
