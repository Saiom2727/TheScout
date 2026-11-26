'use client'

import { useActionState } from 'react'
import { createTournament } from '@/app/actions/sports'
import { ColorPicker, FormMessage, LogoUpload, SubmitButton } from '@/app/components/sports/FormBits'

const FORMATS = [
  { value: 'league', label: 'League', hint: 'Everyone plays everyone. Table decides.' },
  { value: 'groups', label: 'Groups', hint: 'Group stage tables, then knockouts.' },
  { value: 'knockout', label: 'Knockout', hint: 'Lose and you’re out.' },
]

export default function TournamentForm() {
  const [state, action] = useActionState(createTournament, undefined)

  return (
    <form action={action} className="card mt-8 flex flex-col gap-6 p-6 sm:p-8">
      <div>
        <label className="field-label" htmlFor="name">Tournament name</label>
        <input id="name" name="name" required minLength={3} maxLength={80} placeholder="e.g. Sunday Super League 2026" className="input-field text-lg" />
      </div>

      <fieldset>
        <legend className="field-label">Format</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {FORMATS.map((f, i) => (
            <label key={f.value} className="cursor-pointer">
              <input type="radio" name="format" value={f.value} defaultChecked={i === 0} className="peer sr-only" />
              <div className="h-full rounded-2xl border-2 border-ink/10 bg-white p-4 transition-all peer-checked:border-ink peer-checked:bg-volt/30 peer-focus-visible:ring-4 peer-focus-visible:ring-volt hover:border-ink/30">
                <div className="font-display text-lg font-extrabold uppercase">{f.label}</div>
                <div className="text-xs text-ink/50">{f.hint}</div>
              </div>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="sport">Sport</label>
          <select id="sport" name="sport" className="input-field" defaultValue="Football">
            <option>Football</option>
            <option>Futsal</option>
            <option>Hockey</option>
            <option>Basketball</option>
            <option>Handball</option>
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="location">Location</label>
          <input id="location" name="location" placeholder="City or venue" className="input-field" />
        </div>
        <div>
          <label className="field-label" htmlFor="start_date">Starts</label>
          <input id="start_date" name="start_date" type="date" className="input-field" />
        </div>
        <div>
          <label className="field-label" htmlFor="end_date">Ends</label>
          <input id="end_date" name="end_date" type="date" className="input-field" />
        </div>
      </div>

      <div>
        <label className="field-label" htmlFor="description">About</label>
        <textarea id="description" name="description" rows={3} placeholder="Rules, prizes, who can enter…" className="input-field resize-y" />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <LogoUpload label="Tournament logo" />
        <ColorPicker label="Accent colour" />
      </div>

      <FormMessage state={state} />
      <SubmitButton pendingText="Creating…" className="btn-primary w-full py-4 text-lg">
        Create & add teams →
      </SubmitButton>
    </form>
  )
}
