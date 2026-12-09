import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus, Settings, Shield } from 'lucide-react'
import { getMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import { getMyManagedTeams } from '@/features/teams/queries'
import { ButtonLink } from '@/ui/button'
import { EmptyState, PageHeading, SectionTitle } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'

export const metadata: Metadata = { title: 'Teams' }

/**
 * Your teams first (to manage them); everyone else's teams only when you
 * search or choose "Browse all teams". Signed-out visitors see the browse list.
 */
export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; all?: string }>
}) {
  const { q, all } = await searchParams
  const term = q?.trim().replace(/[%_,()]/g, '')
  const me = await getMe()
  const mine = me ? await getMyManagedTeams() : []
  const browsing = !me || !mine.length || !!term || all === '1'

  let teams: TeamCardData[] = []
  if (browsing) {
    const supabase = await createClient()
    let query = supabase
      .from('teams')
      .select('id, slug, name, short_name, primary_color, city, age_group')
      .neq('kind', 'pickup')
      .order('created_at', { ascending: false })
      .limit(60)
    if (term) query = query.ilike('name', `%${term}%`)
    const mineIds = new Set(mine.map((t) => t.id))
    teams = ((await query).data ?? []).filter((t) => term || !mineIds.has(t.id))
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <PageHeading title="Teams">
        <ButtonLink href="/teams/new">
          <Plus className="size-5" aria-hidden /> Create team
        </ButtonLink>
      </PageHeading>

      {mine.length > 0 && !term && (
        <section className="mb-10" aria-label="Your teams">
          <SectionTitle count={mine.length}>Your teams</SectionTitle>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {mine.map((t) => (
              <li key={t.id}>
                <TeamCard team={t} manage />
              </li>
            ))}
          </ul>
        </section>
      )}

      {browsing ? (
        <section aria-label="All teams">
          {mine.length > 0 && !term && <SectionTitle>Other teams</SectionTitle>}
          <SearchForm q={q} />
          {!teams.length ? (
            <EmptyState
              icon={<Shield className="size-6" />}
              title={term ? 'No teams found' : 'No teams yet'}
              hint={term ? 'Try another name.' : 'Create the first one.'}
            />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {teams.map((t) => (
                <li key={t.id}>
                  <TeamCard team={t} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <div className="flex flex-col items-start gap-4">
          <SearchForm q={q} />
          <Link href="/teams?all=1" className="text-sm font-semibold underline">
            Browse all teams
          </Link>
        </div>
      )}
    </div>
  )
}

type TeamCardData = {
  id: string
  slug: string
  name: string
  short_name: string | null
  primary_color: string
  city?: string | null
  age_group?: string | null
}

function TeamCard({ team: t, manage }: { team: TeamCardData; manage?: boolean }) {
  return (
    <div
      className="relative flex h-full flex-col items-center gap-3 rounded-3xl bg-white p-5 text-center ring-1 ring-ink/5 transition-transform hover:-translate-y-1"
      style={{ boxShadow: `inset 0 4px 0 ${t.primary_color}` }}
    >
      <TeamBadge name={t.name} shortName={t.short_name} color={t.primary_color} size="lg" />
      <Link
        href={`/teams/${t.slug}`}
        className="font-display text-lg font-extrabold uppercase leading-tight after:absolute after:inset-0"
      >
        {t.name}
      </Link>
      <span className="text-xs text-ink/65">{[t.age_group, t.city].filter(Boolean).join(' · ')}</span>
      {manage && (
        <Link
          href={`/teams/${t.slug}/manage`}
          className="relative z-10 inline-flex items-center gap-1 rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-white"
          aria-label={`Manage ${t.name}`}
        >
          <Settings className="size-3.5" aria-hidden /> Manage
        </Link>
      )}
    </div>
  )
}

function SearchForm({ q }: { q?: string }) {
  return (
    <form className="mb-6 w-full" role="search">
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
  )
}
