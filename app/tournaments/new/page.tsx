import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { getViewer } from '@/lib/sports/queries'
import TournamentForm from './TournamentForm'

export const metadata: Metadata = { title: 'Host a tournament' }

export default async function NewTournamentPage() {
  const user = await getViewer()
  if (!user) redirect('/login')

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <p className="font-display text-sm font-bold uppercase tracking-[0.3em] text-ink/40">Step 1 of 3</p>
      <h1 className="mt-1 font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight">
        Host a tournament
      </h1>
      <p className="mt-3 text-ink/60">
        Set up the basics. Next you’ll add teams and players, then fixtures. You can change everything later.
      </p>
      <TournamentForm />
    </div>
  )
}
