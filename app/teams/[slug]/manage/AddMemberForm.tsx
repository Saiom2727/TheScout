'use client'

import { useActionState, useState } from 'react'
import { addMember } from '@/app/actions/sports'
import { FormMessage, SubmitButton } from '@/app/components/sports/FormBits'
import { POSITIONS } from '@/lib/sports/types'

export function AddMemberForm({ teamId, takenNumbers }: { teamId: string; takenNumbers: number[] }) {
  const [state, action] = useActionState(addMember, undefined)
  const [role, setRole] = useState<'player' | 'coach' | 'staff'>('player')

  return (
    <form action={action} className="card flex flex-col gap-4 p-5 lg:mt-12">
      <h3 className="font-display text-xl font-extrabold uppercase">Add to roster</h3>
      <input type="hidden" name="team_id" value={teamId} />
      <input type="hidden" name="role" value={role} />

      <div className="grid grid-cols-3 gap-1 rounded-full bg-ink/5 p-1 text-sm font-bold">
        {(['player', 'coach', 'staff'] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRole(r)}
            className={`rounded-full py-1.5 capitalize ${role === r ? 'bg-ink text-white' : 'text-ink/50'}`}
          >
            {r}
          </button>
        ))}
      </div>

      <div>
        <label className="field-label" htmlFor="m-name">Full name</label>
        <input id="m-name" name="display_name" required maxLength={60} placeholder="Alex Morgan" className="input-field" />
      </div>

      {role === 'player' ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label" htmlFor="m-num">Number</label>
              <input id="m-num" name="jersey_number" type="number" min={0} max={99} placeholder="10" className="input-field" />
            </div>
            <div>
              <label className="field-label" htmlFor="m-pos">Position</label>
              <select id="m-pos" name="position" className="input-field" defaultValue="">
                <option value="">—</option>
                {POSITIONS.map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
          </div>
          {takenNumbers.length > 0 && (
            <p className="-mt-2 text-xs text-ink/40">Taken: {[...takenNumbers].sort((a, b) => a - b).join(', ')}</p>
          )}
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="is_captain" className="size-5 accent-ink" /> Captain
          </label>
        </>
      ) : (
        <div>
          <label className="field-label" htmlFor="m-title">Title</label>
          <input
            id="m-title"
            name="staff_title"
            maxLength={40}
            list="staff-titles"
            placeholder={role === 'coach' ? 'Head Coach' : 'Physio'}
            className="input-field"
          />
          <datalist id="staff-titles">
            {['Head Coach', 'Assistant Coach', 'Goalkeeping Coach', 'Fitness Coach', 'Manager', 'Physio', 'Analyst', 'Kit Manager'].map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
      )}

      <p className="text-xs text-ink/40">
        Players don’t need an account. If they join The Scout later, they can tap “This is me” on the team page to claim their spot and stats.
      </p>
      <FormMessage state={state} />
      <SubmitButton pendingText="Adding…">Add {role}</SubmitButton>
    </form>
  )
}
