import type { Metadata } from 'next'
import { IntentLink as Link } from '@/ui/link'
import { Plus, Shield } from 'lucide-react'
import { getMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import { getMyManagedTeams } from '@/features/teams/queries'
import { activePlayersOnly, TEAM_CARD_SELECT, TeamCard, type TeamCardData } from '@/features/teams/team-card'
import { ButtonLink } from '@/ui/button'
import { EmptyState, SectionTitle } from '@/ui/misc'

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
    let query = activePlayersOnly(
      supabase
        .from('teams')
        .select(TEAM_CARD_SELECT)
        .neq('kind', 'pickup')
        .order('created_at', { ascending: false })
        .limit(60),
    )
    if (term) query = query.ilike('name', `%${term}%`)
    const mineIds = new Set(mine.map((t) => t.id))
    teams = ((await query).data ?? []).filter((t) => term || !mineIds.has(t.id))
  }

  return (
    <div>
      <section className="relative overflow-hidden bg-ink text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: 'repeating-linear-gradient(115deg, #fff 0 18px, transparent 18px 64px)',
          }}
        />
        <div className="relative mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <h1 className="font-display text-5xl font-extrabold uppercase italic leading-[0.9] tracking-tight sm:text-6xl">
              Teams
            </h1>
            <p className="mt-3 text-white/75">
              Find a side to follow or play against, or set up your own and invite your squad.
            </p>
            <SearchForm q={q} />
          </div>
          <ButtonLink href="/teams/new" variant="volt" className="self-start md:self-auto">
            <Plus className="size-5" aria-hidden /> Create team
          </ButtonLink>
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-10 sm:px-6">
        {mine.length > 0 && !term && (
          <section aria-label="Your teams">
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
            {term && <SectionTitle count={teams.length}>Results for “{term}”</SectionTitle>}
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
          <Link
            href="/teams?all=1"
            className="self-start rounded-full bg-ink/5 px-4 py-2 text-sm font-semibold hover:bg-ink/10"
          >
            Browse all teams
          </Link>
        )}
      </div>
    </div>
  )
}

function SearchForm({ q }: { q?: string }) {
  return (
    <form className="mt-5 w-full" role="search">
      <label htmlFor="team-search" className="sr-only">
        Search teams
      </label>
      <input
        id="team-search"
        name="q"
        defaultValue={q}
        placeholder="Search by team name"
        className="h-12 w-full max-w-md rounded-xl bg-white px-4 text-[#0c0d10] outline-none ring-2 ring-transparent placeholder:text-[#0c0d10]/55 focus:ring-volt"
      />
    </form>
  )
}
