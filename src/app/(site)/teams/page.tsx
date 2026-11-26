import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus, Shield } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { ButtonLink } from '@/ui/button'
import { EmptyState, PageHeading } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'

export const metadata: Metadata = { title: 'Teams' }

export default async function TeamsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams
  const supabase = await createClient()
  let query = supabase
    .from('teams')
    .select('id, slug, name, short_name, primary_color, city, age_group')
    .neq('kind', 'pickup')
    .order('created_at', { ascending: false })
    .limit(60)
  const term = q?.trim().replace(/[%_,()]/g, '')
  if (term) query = query.ilike('name', `%${term}%`)
  const { data: teams } = await query

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <PageHeading title="Teams">
        <ButtonLink href="/teams/new">
          <Plus className="size-5" aria-hidden /> Create team
        </ButtonLink>
      </PageHeading>
      <form className="mb-6" role="search">
        <label htmlFor="team-search" className="sr-only">
          Search teams
        </label>
        <input
          id="team-search"
          name="q"
          defaultValue={q}
          placeholder="Search teams…"
          className="h-12 w-full max-w-md rounded-xl border-2 border-ink/10 bg-white px-4 outline-none focus:border-ink"
        />
      </form>
      {!teams?.length ? (
        <EmptyState
          icon={<Shield className="size-6" />}
          title={term ? 'No teams found' : 'No teams yet'}
          hint={term ? 'Try another name.' : 'Create the first one.'}
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {teams.map((t) => (
            <li key={t.id}>
              <Link
                href={`/teams/${t.slug}`}
                className="flex h-full flex-col items-center gap-3 rounded-3xl bg-white p-5 text-center ring-1 ring-ink/5 transition-transform hover:-translate-y-1"
                style={{ boxShadow: `inset 0 4px 0 ${t.primary_color}` }}
              >
                <TeamBadge name={t.name} shortName={t.short_name} color={t.primary_color} size="lg" />
                <span className="font-display text-lg font-extrabold uppercase leading-tight">{t.name}</span>
                <span className="text-xs text-ink/65">
                  {[t.age_group, t.city].filter(Boolean).join(' · ')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
