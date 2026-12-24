'use client'

import { confirmDialog } from '@/ui/confirm'
import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import { copyText } from '@/lib/clipboard'
import { bracketPairs, knockoutOptions } from '@/lib/sports/standings'
import type { TeamLite } from '@/lib/sports/types'
import { ActionButton } from '@/ui/client'
import { buttonClasses } from '@/ui/button'
import { cx } from '@/ui/cx'
import {
  ActionForm,
  ColorPicker,
  Field,
  FormAlert,
  Select,
  SelectField,
  SubmitButton,
  TextAreaField,
  TimezoneField,
  SuggestField,
} from '@/ui/form'
import { searchPeople } from '@/features/notifications/actions'
import {
  addEntry,
  addFixture,
  concludeEdition,
  createCompetition,
  deleteEdition,
  drawGroups,
  generateFixtures,
  generateKnockoutStage,
  redrawBracket,
  undoKnockoutStage,
  joinByInvite,
  requestEntry,
  resolveEntryRequest,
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

/** 5-a-side, 6-a-side… (blank = not set). */
function TeamSizeSelect({ defaultValue }: { defaultValue: number | null }) {
  return (
    <SelectField label="Team size" name="team_size" defaultValue={defaultValue ? String(defaultValue) : ''}>
      <option value="">Not set</option>
      {[5, 6, 7, 8, 9, 11, 3, 4, 10]
        .sort((a, b) => a - b)
        .map((n) => (
          <option key={n} value={n}>
            {n}-a-side
          </option>
        ))}
    </SelectField>
  )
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Field label="Starts" name="starts_on" type="date" errors={errors?.starts_on} />
        <Field label="Start time" name="start_time" type="time" errors={errors?.start_time} />
        <Field label="Ends" name="ends_on" type="date" errors={errors?.ends_on} />
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,1fr)_180px]">
        <Field label="Venue" name="location" placeholder="Ground, turf or city" errors={errors?.location} />
        <TeamSizeSelect defaultValue={null} />
      </div>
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
  const [chosenMode, setMode] = useState<'new' | 'mine'>(myTeams.length ? 'mine' : 'new')
  // Once the last own team is entered the toggle disappears, so fall back to a new team.
  const mode = myTeams.length ? chosenMode : 'new'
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
  const [unit, setUnit] = useState<'days' | 'minutes'>('days')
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
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-white/75">Spacing</legend>
        <div className="grid grid-cols-2 gap-2 rounded-full bg-white/10 p-1 text-sm font-bold">
          {(
            [
              ['days', 'Days apart'],
              ['minutes', 'Same day (minutes)'],
            ] as const
          ).map(([v, label]) => (
            <label
              key={v}
              className={cx(
                'cursor-pointer rounded-full px-3 py-2 text-center has-focus-visible:outline-2 has-focus-visible:outline-volt',
                unit === v ? 'bg-volt text-ink' : 'text-white/80',
              )}
            >
              <input
                type="radio"
                name="interval_unit"
                value={v}
                checked={unit === v}
                onChange={() => setUnit(v)}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
        {unit === 'days' ? (
          <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-widest text-white/75">
            Days between rounds
            <input
              name="days_between"
              type="number"
              min={1}
              max={60}
              defaultValue={7}
              className="h-12 rounded-xl bg-white px-4 text-base text-ink"
            />
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-widest text-white/75">
              Minutes between kick-offs
              <input
                name="minutes_between"
                type="number"
                min={5}
                max={480}
                step={5}
                defaultValue={30}
                className="h-12 rounded-xl bg-white px-4 text-base text-ink"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-widest text-white/75">
              Pitches (games at once)
              <input
                name="pitches"
                type="number"
                min={1}
                max={8}
                defaultValue={1}
                className="h-12 rounded-xl bg-white px-4 text-base text-ink"
              />
            </label>
          </div>
        )}
      </fieldset>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="double_round" className="size-5 accent-volt" /> Home & away
      </label>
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
    team_size: number | null
    start_time: string | null
    registration_open: boolean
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
      <label className="flex items-start gap-3 rounded-2xl bg-ink/5 p-4">
        <input
          type="checkbox"
          name="registration_open"
          defaultChecked={edition.registration_open}
          className="mt-1 size-5 accent-[#0c0d10]"
        />
        <span>
          <span className="block font-semibold">Registration open</span>
          <span className="text-sm text-ink/65">
            Teams can ask to join or join by link. Untick to close entries (you can still add teams yourself).
          </span>
        </span>
      </label>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Field
          label="Season"
          name="season_label"
          defaultValue={edition.season_label}
          errors={errors?.season_label}
        />
        <Field
          label="Starts"
          name="starts_on"
          type="date"
          defaultValue={edition.starts_on ?? ''}
          errors={errors?.starts_on}
        />
        <Field
          label="Ends"
          name="ends_on"
          type="date"
          defaultValue={edition.ends_on ?? ''}
          errors={errors?.ends_on}
        />
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field
          label="Start time"
          name="start_time"
          type="time"
          defaultValue={edition.start_time?.slice(0, 5) ?? ''}
          errors={errors?.start_time}
        />
        <TeamSizeSelect defaultValue={edition.team_size} />
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field
          label="Venue"
          name="location"
          defaultValue={edition.location ?? ''}
          errors={errors?.location}
        />
        <Field
          label="Timezone"
          name="timezone"
          defaultValue={edition.timezone}
          hint="IANA name, e.g. Asia/Kolkata"
          errors={errors?.timezone}
        />
      </div>
      <TextAreaField
        label="About"
        name="description"
        defaultValue={edition.description ?? ''}
        errors={errors?.description}
      />
      <fieldset>
        <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-ink/65">
          Points & match length
        </legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field
            label="Win"
            name="points_win"
            type="number"
            min={0}
            max={10}
            defaultValue={edition.points_win}
            errors={errors?.points_win}
          />
          <Field
            label="Draw"
            name="points_draw"
            type="number"
            min={0}
            max={10}
            defaultValue={edition.points_draw}
            errors={errors?.points_draw}
          />
          <Field
            label="Loss"
            name="points_loss"
            type="number"
            min={0}
            max={10}
            defaultValue={edition.points_loss}
            errors={errors?.points_loss}
          />
          <Field
            label="Minutes"
            name="match_minutes"
            type="number"
            min={10}
            max={150}
            defaultValue={edition.match_minutes}
            errors={errors?.match_minutes}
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
                // If copying is blocked the field can still be selected by hand.
                if (await copyText(url)) {
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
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
              onClick={async () => {
                if (await confirmDialog('Make a new link? The old one stops working.'))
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
          onClick={async () => {
            if (
              await confirmDialog(
                `Draw ${teamCount} teams into ${count} groups? Current groups are replaced.`,
              )
            )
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
export function KnockoutStageForm({ editionId, groupSizes }: { editionId: string; groupSizes: number[] }) {
  const options = knockoutOptions(groupSizes)
  const [perGroup, setPerGroup] = useState(
    options.find((o) => o.perGroup === 2)?.perGroup ?? options[0]?.perGroup ?? 1,
  )
  const { pending, run, note } = useRun()
  const teams = options.find((o) => o.perGroup === perGroup)?.teams ?? 0
  if (!options.length)
    return (
      <p className="rounded-3xl bg-ink/5 p-5 text-sm text-ink/75">
        There aren’t enough teams in the groups for a knockout stage yet.
      </p>
    )
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-ink p-5 text-white">
      <h3 className="font-display text-xl font-extrabold uppercase text-volt">Knockout stage</h3>
      <p className="text-sm text-white/75">
        Takes the top teams from each group table into a bracket. Group winners meet runners-up from another
        group; later rounds appear as results come in.
      </p>
      <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-widest text-white/75">
        Teams through per group
        <Select
          value={perGroup}
          onChange={(e) => setPerGroup(Number(e.currentTarget.value))}
          className="h-12 rounded-xl bg-white pl-4 text-base font-medium normal-case tracking-normal text-ink"
        >
          {options.map((o) => (
            <option key={o.perGroup} value={o.perGroup}>
              Top {o.perGroup} ({o.teams} teams)
            </option>
          ))}
        </Select>
      </label>
      <button
        type="button"
        disabled={pending}
        onClick={async () => {
          if (await confirmDialog(`Create the knockout stage with ${teams} teams?`))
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

/**
 * Organisers: see the knockout seeding, move teams up or down to change who
 * meets whom in round 1, and redraw. Or undo the whole knockout stage.
 * Only while no knockout match has started.
 */
export function BracketEditor({
  editionId,
  seeds,
  started,
}: {
  editionId: string
  seeds: TeamLite[]
  started: boolean
}) {
  const [order, setOrder] = useState(seeds)
  const { pending, run, note } = useRun()
  const changed = order.some((t, i) => t.id !== seeds[i]?.id)
  const pairs = bracketPairs(order.map((t, i) => ({ team: t, seed: i + 1 })))
  const move = (i: number, by: -1 | 1) =>
    setOrder((o) => {
      const next = [...o]
      const j = i + by
      if (j < 0 || j >= next.length) return o
      ;[next[i], next[j]] = [next[j]!, next[i]!]
      return next
    })
  const label = (x: { team: TeamLite; seed: number } | null) =>
    x ? `${x.team.name} (seed ${x.seed})` : 'bye'
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-ink p-5 text-white">
      <h3 className="font-display text-xl font-extrabold uppercase text-volt">Knockout stage is on</h3>
      <p className="text-sm text-white/75">
        Seed 1 meets the last seed, seed 2 the second to last, and so on, so the best teams meet late. With
        fewer teams than the bracket holds, the best seeds get byes and the lowest seeds play the extra
        matches.
      </p>
      {started ? (
        <p className="rounded-xl bg-white/10 px-3 py-2 text-sm">
          A knockout match has started, so the draw is locked.
        </p>
      ) : (
        <>
          <ol className="flex flex-col gap-1" aria-label="Seeding">
            {order.map((t, i) => (
              <li key={t.id} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-1.5 text-sm">
                <span className="w-6 font-bold text-volt">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{t.name}</span>
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0 || pending}
                  aria-label={`Move ${t.name} up`}
                  className="rounded-full px-2 py-0.5 font-bold hover:bg-white/10 disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === order.length - 1 || pending}
                  aria-label={`Move ${t.name} down`}
                  className="rounded-full px-2 py-0.5 font-bold hover:bg-white/10 disabled:opacity-30"
                >
                  ↓
                </button>
              </li>
            ))}
          </ol>
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-widest text-white/75">First round</p>
            <ul className="flex flex-col gap-1 text-sm" aria-label="First round pairings">
              {pairs.map(([a, b], k) => (
                <li key={k} className="rounded-xl bg-white/5 px-3 py-1.5">
                  {label(a)} <span className="text-white/60">v</span> {label(b)}
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            disabled={pending || !changed}
            onClick={async () => {
              if (await confirmDialog('Redraw the first round with this seeding?'))
                run(() =>
                  redrawBracket(
                    editionId,
                    order.map((t) => t.id),
                  ),
                )
            }}
            className="rounded-full bg-volt px-5 py-3 font-display font-bold uppercase text-ink disabled:opacity-50"
          >
            {pending ? 'Saving…' : 'Save seeding'}
          </button>
          {changed && (
            <button
              type="button"
              onClick={() => setOrder(seeds)}
              className="self-start rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-white/10"
            >
              Reset changes
            </button>
          )}
          <ActionButton
            action={undoKnockoutStage.bind(null, editionId)}
            confirm="Undo the knockout stage? Its matches are deleted and you can create it again."
            className="self-start rounded-full px-3 py-1.5 text-sm font-semibold text-white/85 hover:bg-white/10"
          >
            Undo knockout stage
          </ActionButton>
        </>
      )}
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

/** Visitor → organiser: "let my team in", with a phone number to reach them. */
export function RequestToJoinForm({
  editionId,
  slug,
  myTeams,
  defaultName,
}: {
  editionId: string
  slug: string
  myTeams: TeamLite[]
  defaultName: string
}) {
  const [state, action] = useActionState(requestEntry, null)
  const [mode, setMode] = useState<'mine' | 'new'>(myTeams.length ? 'mine' : 'new')
  const errors = state && !state.ok ? state.fieldErrors : undefined
  if (state?.ok)
    return (
      <p role="status" className="rounded-2xl bg-volt p-4 font-semibold">
        {state.message}
      </p>
    )
  return (
    <ActionForm action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="edition_id" value={editionId} />
      <input type="hidden" name="slug" value={slug} />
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
        <Field
          label="Team name"
          name="team_name"
          required
          maxLength={60}
          placeholder="Riverside FC"
          hint="Created for you if the organiser accepts."
          errors={errors?.team_name}
        />
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field
          label="Contact name"
          name="contact_name"
          required
          maxLength={60}
          defaultValue={defaultName}
          autoComplete="name"
          errors={errors?.contact_name}
        />
        <Field
          label="Phone number"
          name="phone"
          type="tel"
          required
          maxLength={20}
          inputMode="tel"
          autoComplete="tel"
          placeholder="+44 7700 900123"
          errors={errors?.phone}
        />
      </div>
      <TextAreaField
        label="Message (optional)"
        name="note"
        maxLength={280}
        placeholder="Squad size, kit colour, anything the organiser should know"
        errors={errors?.note}
      />
      <FormAlert state={state} />
      <SubmitButton pendingText="Sending…">Send request</SubmitButton>
      <p className="text-xs text-ink/65">Only the tournament’s organisers see your phone number.</p>
    </ActionForm>
  )
}

type RequestRow = {
  id: string
  team_name: string | null
  contact_name: string
  phone: string
  note: string | null
  created_at: string
  team: TeamLite | null
  requester: { actor: { handle: string; display_name: string } } | null
}

/** Organisers: pending join requests with contact details; accept (pick a group) or decline. */
export function EntryRequestsPanel({
  requests,
  groups,
}: {
  requests: RequestRow[]
  groups: string[] | null
}) {
  if (requests.length === 0) return null
  return (
    <section aria-labelledby="requests-title" className="flex flex-col gap-3 rounded-3xl bg-volt p-5">
      <h3 id="requests-title" className="font-display text-xl font-extrabold uppercase">
        Join requests ({requests.length})
      </h3>
      <ul className="flex flex-col gap-3">
        {requests.map((r) => (
          <EntryRequestItem key={r.id} r={r} groups={groups} />
        ))}
      </ul>
    </section>
  )
}

function EntryRequestItem({ r, groups }: { r: RequestRow; groups: string[] | null }) {
  const [group, setGroup] = useState('')
  const { pending, run, note } = useRun()
  const teamName = r.team?.name ?? r.team_name ?? 'New team'
  return (
    <li className="flex flex-col gap-3 rounded-2xl bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-lg font-extrabold uppercase">
          {teamName}
          {!r.team && <span className="ml-2 text-xs font-bold normal-case text-ink/65">(new team)</span>}
        </p>
        {r.requester && (
          <a href={`/u/${r.requester.actor.handle}`} className="text-sm font-semibold underline">
            @{r.requester.actor.handle}
          </a>
        )}
      </div>
      <dl className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="inline font-semibold">Contact: </dt>
          <dd className="inline">{r.contact_name}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Phone: </dt>
          <dd className="inline">
            <a href={`tel:${r.phone.replace(/[^+0-9]/g, '')}`} className="underline">
              {r.phone}
            </a>
          </dd>
        </div>
        {r.note && <dd className="text-ink/75 sm:col-span-2">“{r.note}”</dd>}
      </dl>
      <div className="flex flex-wrap items-end gap-2">
        {groups && (
          <label className="flex flex-col gap-1 text-xs font-bold uppercase tracking-widest text-ink/70">
            Group
            <Select
              compact
              value={group}
              onChange={(e) => setGroup(e.currentTarget.value)}
              className="h-10 rounded-xl border-2 border-ink/10 bg-white pl-3 text-sm font-medium normal-case tracking-normal"
            >
              <option value="">Smallest group</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  Group {g}
                </option>
              ))}
            </Select>
          </label>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => resolveEntryRequest(r.id, true, group))}
          className="h-10 rounded-full bg-ink px-5 text-sm font-bold text-white disabled:opacity-50"
        >
          Accept
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={async () => {
            if (
              await confirmDialog(`Decline ${teamName}’s request?`, { confirmLabel: 'Decline', danger: true })
            )
              run(() => resolveEntryRequest(r.id, false))
          }}
          className="h-10 rounded-full px-4 text-sm font-semibold text-live hover:bg-live/10 disabled:opacity-50"
        >
          Decline
        </button>
      </div>
      {note}
    </li>
  )
}
