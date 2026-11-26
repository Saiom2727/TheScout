import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { getViewer } from '@/lib/sports/queries'
import { TeamForm } from '../TeamForm'

export const metadata: Metadata = { title: 'Create a team' }

export default async function NewTeamPage() {
  const user = await getViewer()
  if (!user) redirect('/login')
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight">Create a team</h1>
      <p className="mt-3 text-ink/60">You’ll be the team admin. Add players and coaches on the next screen.</p>
      <TeamForm />
    </div>
  )
}
