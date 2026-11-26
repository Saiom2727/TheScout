'use client'

import { useActionState } from 'react'
import { createTeam, updateTeam } from '@/app/actions/sports'
import { ColorPicker, FormMessage, LogoUpload, SubmitButton } from '@/app/components/sports/FormBits'
import type { Team } from '@/lib/sports/types'

/** Create a team (no `team`) or edit one. */
export function TeamForm({ team }: { team?: Team }) {
  const [state, action] = useActionState(team ? updateTeam : createTeam, undefined)

  return (
    <form action={action} className="card mt-8 flex flex-col gap-5 p-6 sm:p-8">
      {team && <input type="hidden" name="id" value={team.id} />}
      <div className="grid grid-cols-[1fr_100px] gap-3">
        <div>
          <label className="field-label" htmlFor="t-name">Team name</label>
          <input id="t-name" name="name" required minLength={2} maxLength={60} defaultValue={team?.name} placeholder="Riverside FC" className="input-field text-lg" />
        </div>
        <div>
          <label className="field-label" htmlFor="t-short">Short</label>
          <input id="t-short" name="short_name" maxLength={4} defaultValue={team?.short_name ?? ''} placeholder="RFC" className="input-field text-lg uppercase" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {!team && (
          <div>
            <label className="field-label" htmlFor="t-sport">Sport</label>
            <select id="t-sport" name="sport" className="input-field" defaultValue="Football">
              <option>Football</option>
              <option>Futsal</option>
              <option>Hockey</option>
              <option>Basketball</option>
              <option>Handball</option>
            </select>
          </div>
        )}
        <div>
          <label className="field-label" htmlFor="t-city">City</label>
          <input id="t-city" name="city" defaultValue={team?.city ?? ''} className="input-field" />
        </div>
        <div>
          <label className="field-label" htmlFor="t-founded">Founded</label>
          <input id="t-founded" name="founded_year" type="number" min={1800} max={2100} defaultValue={team?.founded_year ?? ''} placeholder="2019" className="input-field" />
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor="t-bio">Bio</label>
        <textarea id="t-bio" name="bio" rows={3} defaultValue={team?.bio ?? ''} placeholder="Who you are, where you train, what you’re about." className="input-field resize-y" />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <LogoUpload label="Crest / logo" defaultValue={team?.logo_url} />
        <ColorPicker defaultValue={team?.primary_color ?? '#0c0d10'} />
      </div>
      <FormMessage state={state} />
      <SubmitButton className="btn-primary w-full py-4 text-lg" pendingText="Saving…">
        {team ? 'Save team' : 'Create team →'}
      </SubmitButton>
    </form>
  )
}
