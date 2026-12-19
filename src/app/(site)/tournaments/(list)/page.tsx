import type { Metadata } from 'next'
import { Plus, Trophy } from 'lucide-react'
import { getMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import type { MatchRow } from '@/lib/sports/types'
import { EDITION_CARD_SELECT, EditionCard, withNextFixture } from '@/features/competitions/edition-card'
import { editionPhase } from '@/features/competitions/queries'
import { DiscoverSearch } from '@/features/discover/search'
import { MATCH_SELECT, MatchCard } from '@/features/matches/match-card'
import { ButtonLink } from '@/ui/button'
import { EmptyState, SectionTitle } from '@/ui/misc'

export const metadata: Metadata = { title: 'Tournaments' }

export default async function TournamentsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams
  // Keep `_`: in ILIKE it still matches itself.
  const term = (q ?? '')
    .trim()
    .replace(/[%,()*\\]/g, '')
    .slice(0, 60)
  const supabase = await createClient()
  let editionsQuery = supabase
    .from('competition_editions')
    .select(EDITION_CARD_SELECT)
    .order('starts_on', { ascending: false, nullsFirst: true })
    .limit(60)
  if (term) editionsQuery = editionsQuery.ilike('competition.name', `%${term}%`)
  const me = await getMe()
  const [{ data: editions }, { data: live }, { data: mine }] = await Promise.all([
    withNextFixture(editionsQuery),
    term
      ? Promise.resolve({ data: [] })
      : supabase.from('matches').select(MATCH_SELECT).eq('status', 'live').limit(6),
    me
      ? supabase.from('competition_staff').select('edition_id').eq('profile_id', me.id)
      : Promise.resolve({ data: [] }),
  ])
  const list = editions ?? []
  const mineIds = new Set((mine ?? []).map((m) => m.edition_id))
  const sections: [string, typeof list][] = term
    ? [[`Results for “${term}”`, list]]
    : [
        ['You’re running', list.filter((e) => mineIds.has(e.id))],
        ['Happening now', list.filter((e) => editionPhase(e) === 'live')],
        ['Upcoming', list.filter((e) => editionPhase(e) === 'upcoming')],
        ['Completed', list.filter((e) => editionPhase(e) === 'completed')],
      ]

  return (
    <div>
      {/* Only the glow clips: the search suggestions hang below the header. */}
      <section className="relative bg-ink text-white">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -right-24 -top-24 size-96 rounded-full bg-volt/20 blur-3xl" />
        </div>
        <div className="relative mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mb-3 font-display text-sm font-bold uppercase tracking-[0.3em] text-volt">
              Tournaments
            </p>
            <h1 className="max-w-xl font-display text-5xl font-extrabold uppercase italic leading-[0.9] tracking-tight sm:text-7xl">
              Every match. <span className="text-volt">Every goal.</span>
            </h1>
            <p className="mt-4 max-w-md text-white/75">
              Host a tournament, enter teams, and log results live. Tables and top scorers update themselves.
            </p>
            <form className="mt-5 w-full" role="search">
              <DiscoverSearch
                scope="tournaments"
                defaultValue={term}
                id="tournament-search"
                placeholder="Search by tournament name"
              />
            </form>
          </div>
          <ButtonLink href="/tournaments/new" variant="volt" className="self-start md:self-auto">
            <Plus className="size-5" aria-hidden /> Host a tournament
          </ButtonLink>
        </div>
      </section>

      <div className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-10 sm:px-6">
        {(live as unknown as MatchRow[] | null)?.length ? (
          <section>
            <SectionTitle>
              <span className="live-dot" /> Live now
            </SectionTitle>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(live as unknown as MatchRow[]).map((m) => (
                <MatchCard key={m.id} match={m} showCompetition />
              ))}
            </div>
          </section>
        ) : null}
        {sections
          .filter(([, l]) => l.length)
          .map(([title, l]) => (
            <section key={title}>
              <SectionTitle>{title}</SectionTitle>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {l.map((e) => (
                  <EditionCard key={e.id} e={e} teamCount={e.entries?.[0]?.count ?? 0} />
                ))}
              </div>
            </section>
          ))}
        {list.length === 0 && term && (
          <EmptyState
            icon={<Trophy className="size-6" />}
            title="No tournaments found"
            hint="Try another name."
          />
        )}
        {list.length === 0 && !term && (
          <EmptyState
            icon={<Trophy className="size-6" />}
            title="No tournaments yet"
            hint="Be the first to host one. It takes about a minute."
          >
            <ButtonLink href="/tournaments/new">Host a tournament</ButtonLink>
          </EmptyState>
        )}
      </div>
    </div>
  )
}
