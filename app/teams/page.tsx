import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus, Shield } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import type { Team } from '@/lib/sports/types'
import TeamBadge from '../components/sports/TeamBadge'
import { EmptyState } from '../components/sports/MatchCard'

export const metadata: Metadata = { title: 'Teams' }

export default async function TeamsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams
  const supabase = await createClient()
  let query = supabase.from('teams').select('*').order('created_at', { ascending: false }).limit(60)
  if (q) query = query.ilike('name', `%${q.replace(/[%_]/g, '')}%`)
  const { data } = await query
  const teams = (data ?? []) as Team[]

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight">Teams</h1>
          <p className="mt-2 text-ink/60">Squads, staff and results for every team on The Scout.</p>
        </div>
        <Link href="/teams/new" className="btn-primary self-start">
          <Plus className="size-5" /> Create team
        </Link>
      </div>

      <form className="mb-6">
        <input name="q" defaultValue={q} placeholder="Search teams…" className="input-field max-w-md" />
      </form>

      {teams.length === 0 ? (
        <EmptyState icon={<Shield className="size-7" />} title={q ? 'No teams found' : 'No teams yet'} hint={q ? 'Try another name.' : 'Create the first one.'} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {teams.map((team) => (
            <Link
              key={team.id}
              href={`/teams/${team.slug}`}
              className="card group flex flex-col items-center gap-3 p-5 text-center transition-all hover:-translate-y-1"
              style={{ boxShadow: `inset 0 4px 0 ${team.primary_color}` }}
            >
              <TeamBadge name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="lg" />
              <div>
                <div className="font-display text-lg font-extrabold uppercase leading-tight group-hover:underline">{team.name}</div>
                <div className="text-xs text-ink/40">{[team.sport, team.city].filter(Boolean).join(' · ')}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
