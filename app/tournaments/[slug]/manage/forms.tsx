'use client'

import { useActionState, useState } from 'react'
import {
  addTeamToTournament,
  createMatch,
  deleteTournament,
  generateFixtures,
  updateTournament,
} from '@/app/actions/sports'
import { ColorPicker, FormMessage, LogoUpload, SubmitButton, TzField } from '@/app/components/sports/FormBits'
import ConfirmButton from '@/app/components/sports/ConfirmButton'
import type { TeamLite, Tournament } from '@/lib/sports/types'

export function AddTeamForm({
  tournamentId,
  myTeams,
  usesGroups,
  groups,
}: {
  tournamentId: string
  myTeams: TeamLite[]
  usesGroups: boolean
  groups: string[]
}) {
  const [state, action] = useActionState(addTeamToTournament, undefined)
  const [mode, setMode] = useState<'new' | 'existing'>('new')

  return (
    <div className="card p-5 lg:mt-12">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-display text-xl font-extrabold uppercase">Add a team</h3>
        {myTeams.length > 0 && (
          <div className="flex rounded-full bg-ink/5 p-1 text-xs font-bold">
            {(['new', 'existing'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-full px-3 py-1 uppercase ${mode === m ? 'bg-white shadow-sm' : 'text-ink/50'}`}
              >
                {m === 'new' ? 'New' : 'My teams'}
              </button>
            ))}
          </div>
        )}
      </div>
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="tournament_id" value={tournamentId} />
        {mode === 'existing' && myTeams.length > 0 ? (
          <div>
            <label className="field-label" htmlFor="team_id">Team</label>
            <select id="team_id" name="team_id" required className="input-field">
              {myTeams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-[1fr_90px] gap-3">
              <div>
                <label className="field-label" htmlFor="team-name">Team name</label>
                <input id="team-name" name="name" required minLength={2} maxLength={60} placeholder="Riverside FC" className="input-field" />
              </div>
              <div>
                <label className="field-label" htmlFor="short_name">Short</label>
                <input id="short_name" name="short_name" maxLength={4} placeholder="RFC" className="input-field uppercase" />
              </div>
            </div>
            <ColorPicker />
            <LogoUpload />
          </>
        )}
        {usesGroups && (
          <div>
            <label className="field-label" htmlFor="group_name">Group</label>
            <input id="group_name" name="group_name" list="groups" maxLength={20} placeholder="A" className="input-field uppercase" />
            <datalist id="groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
          </div>
        )}
        <FormMessage state={state} />
        <SubmitButton pendingText="Adding…">Add team</SubmitButton>
      </form>
    </div>
  )
}

export function GenerateFixturesForm({ tournamentId }: { tournamentId: string }) {
  const [state, action] = useActionState(generateFixtures, undefined)
  return (
    <form action={action} className="card flex flex-col gap-4 bg-ink p-5 text-white lg:mt-12">
      <div>
        <h3 className="font-display text-xl font-extrabold uppercase text-volt">Auto-schedule</h3>
        <p className="text-sm text-white/60">Every team plays every other team (within its group).</p>
      </div>
      <input type="hidden" name="tournament_id" value={tournamentId} />
      <TzField />
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="field-label !text-white/50" htmlFor="first_kickoff">First kick-off</label>
          <input id="first_kickoff" name="first_kickoff" type="datetime-local" className="input-field" />
        </div>
        <div>
          <label className="field-label !text-white/50" htmlFor="days_between">Days between rounds</label>
          <input id="days_between" name="days_between" type="number" min={0} max={60} defaultValue={7} className="input-field" />
        </div>
        <label className="mt-6 flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="double_round" className="size-5 accent-volt" /> Home & away
        </label>
      </div>
      <FormMessage state={state} />
      <SubmitButton className="btn-volt" pendingText="Scheduling…">Generate fixtures</SubmitButton>
    </form>
  )
}

export function AddFixtureForm({ tournamentId, teams }: { tournamentId: string; teams: TeamLite[] }) {
  const [state, action] = useActionState(createMatch, undefined)
  return (
    <form action={action} className="card flex flex-col gap-4 p-5">
      <h3 className="font-display text-xl font-extrabold uppercase">Add a fixture</h3>
      <input type="hidden" name="tournament_id" value={tournamentId} />
      <TzField />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="home_team_id">Home</label>
          <select id="home_team_id" name="home_team_id" required className="input-field" defaultValue="">
            <option value="" disabled>Pick…</option>
            {teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="away_team_id">Away</label>
          <select id="away_team_id" name="away_team_id" required className="input-field" defaultValue="">
            <option value="" disabled>Pick…</option>
            {teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label className="field-label" htmlFor="kickoff_at">Kick-off</label>
          <input id="kickoff_at" name="kickoff_at" type="datetime-local" className="input-field" />
        </div>
        <div>
          <label className="field-label" htmlFor="round">Round</label>
          <input id="round" name="round" list="round-names" placeholder="Final" className="input-field" />
          <datalist id="round-names">
            {['Round of 16', 'Quarter-final', 'Semi-final', 'Third place', 'Final'].map((r) => <option key={r} value={r} />)}
          </datalist>
        </div>
        <div>
          <label className="field-label" htmlFor="venue">Venue</label>
          <input id="venue" name="venue" placeholder="Pitch 1" className="input-field" />
        </div>
      </div>
      <FormMessage state={state} />
      <SubmitButton pendingText="Adding…">Add fixture</SubmitButton>
    </form>
  )
}

export function TournamentSettingsForm({ t }: { t: Tournament }) {
  const [state, action] = useActionState(updateTournament, undefined)
  return (
    <form action={action} className="card flex flex-col gap-5 p-6">
      <input type="hidden" name="id" value={t.id} />
      <div>
        <label className="field-label" htmlFor="s-name">Name</label>
        <input id="s-name" name="name" required defaultValue={t.name} className="input-field" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="field-label" htmlFor="s-location">Location</label>
          <input id="s-location" name="location" defaultValue={t.location ?? ''} className="input-field" />
        </div>
        <div>
          <label className="field-label" htmlFor="s-start">Starts</label>
          <input id="s-start" name="start_date" type="date" defaultValue={t.start_date ?? ''} className="input-field" />
        </div>
        <div>
          <label className="field-label" htmlFor="s-end">Ends</label>
          <input id="s-end" name="end_date" type="date" defaultValue={t.end_date ?? ''} className="input-field" />
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor="s-desc">About</label>
        <textarea id="s-desc" name="description" rows={3} defaultValue={t.description ?? ''} className="input-field resize-y" />
      </div>
      <fieldset>
        <legend className="field-label">Points</legend>
        <div className="grid grid-cols-3 gap-3">
          {(['win', 'draw', 'loss'] as const).map((k) => (
            <label key={k} className="text-sm font-semibold capitalize">
              {k}
              <input name={`points_${k}`} type="number" min={0} max={10} defaultValue={t[`points_${k}`]} className="input-field mt-1" />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-6 sm:grid-cols-2">
        <LogoUpload label="Logo" defaultValue={t.logo_url} />
        <ColorPicker label="Accent colour" defaultValue={t.primary_color} />
      </div>
      <FormMessage state={state} />
      <SubmitButton>Save changes</SubmitButton>
    </form>
  )
}

export function DangerZone({ id, name }: { id: string; name: string }) {
  return (
    <div className="rounded-3xl border-2 border-dashed border-live/30 p-5">
      <h3 className="font-display text-lg font-extrabold uppercase text-live">Danger zone</h3>
      <p className="mb-4 text-sm text-ink/50">Deletes the tournament and all its matches. Teams and players are kept.</p>
      <ConfirmButton
        action={deleteTournament.bind(null, id)}
        confirm={`Delete “${name}” and all of its matches? This can’t be undone.`}
        label="Delete tournament"
        className="btn-secondary !border-live/30 !text-live"
      />
    </div>
  )
}
