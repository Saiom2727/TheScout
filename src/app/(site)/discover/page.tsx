import type { Metadata } from 'next'
import { IntentLink as Link } from '@/ui/link'
import { MapPin } from 'lucide-react'
import { avatarUrl } from '@/lib/avatar'
import { POSITION_LABELS } from '@/lib/sports/types'
import { createClient } from '@/lib/supabase/server'
import { EDITION_CARD_SELECT, EditionCard, withNextFixture } from '@/features/competitions/edition-card'
import { ORG_KIND_LABELS } from '@/features/orgs/queries'
import { activePlayersOnly, TEAM_CARD_SELECT, TeamCard } from '@/features/teams/team-card'
import { cx } from '@/ui/cx'
import { Avatar, EmptyState } from '@/ui/misc'

export const metadata: Metadata = { title: 'Discover' }

const TABS = [
  { key: 'people', label: 'People', blurb: 'Players, coaches, referees and scouts near you.' },
  { key: 'clubs', label: 'Clubs', blurb: 'Clubs, academies and colleges on The Scout.' },
  { key: 'teams', label: 'Teams', blurb: 'Every side, from Sunday league to academy squads.' },
  {
    key: 'tournaments',
    label: 'Tournaments',
    blurb: 'Cups and leagues: open for entries, live or finished.',
  },
] as const
type Tab = (typeof TABS)[number]['key']
const ROLES = ['player', 'coach', 'referee', 'scout'] as const
const ROLE_PLURAL = { player: 'Players', coach: 'Coaches', referee: 'Referees', scout: 'Scouts' } as const
// One tint per role so a card says who someone is at a glance.
const ROLE_TONE: Record<string, string> = {
  player: 'bg-volt text-[#0c0d10]',
  coach: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  referee: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  scout: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300',
}

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string; role?: string }>
}) {
  const params = await searchParams
  const tab: Tab = TABS.some((t) => t.key === params.tab) ? (params.tab as Tab) : 'people'
  const current = TABS.find((t) => t.key === tab)!
  const role = ROLES.find((r) => r === params.role)
  // Strip characters that have meaning in PostgREST filter syntax. (Keep
  // underscores: handles use them, and in ILIKE `_` still matches itself.)
  const q = (params.q ?? '')
    .replace(/[%,()*\\]/g, ' ')
    .trim()
    .slice(0, 60)
  const supabase = await createClient()
  const link = (over: Record<string, string | undefined>) => {
    const sp = new URLSearchParams()
    for (const [k, v] of Object.entries({ tab, q: q || undefined, role, ...over })) if (v) sp.set(k, v)
    return `/discover?${sp.toString()}`
  }

  let results: React.ReactNode = null
  if (tab === 'people' || tab === 'clubs') {
    let query = supabase
      .from('actors')
      .select(
        'id, kind, handle, display_name, avatar_color, avatar_path, bio, organization:organizations(kind, city), profile:profiles!profiles_actor_id_fkey(city, primary_position, person_roles(role))',
      )
      .eq('kind', tab === 'people' ? 'person' : 'organization')
      .order('created_at', { ascending: false })
      .limit(40)
    if (q) query = query.or(`display_name.ilike.%${q}%,handle.ilike.%${q}%`)
    const { data } = await query
    let rows = data ?? []
    if (tab === 'people' && role)
      rows = rows.filter((a) => a.profile?.person_roles.some((r) => r.role === role))
    if (tab === 'clubs') rows = rows.filter((a) => a.organization?.kind !== 'community')
    results = rows.length ? (
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((a) => {
          const city = a.profile?.city ?? a.organization?.city
          const position = a.profile?.primary_position
          return (
            <li key={a.id}>
              <Link
                href={a.kind === 'person' ? `/u/${a.handle}` : `/org/${a.handle}`}
                className="group relative flex h-full items-center gap-4 overflow-hidden rounded-3xl bg-white p-4 pl-5 ring-1 ring-ink/5 hover:ring-ink/20"
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 w-1.5"
                  style={{ background: a.avatar_color }}
                />
                <Avatar
                  name={a.display_name}
                  color={a.avatar_color}
                  src={avatarUrl(a.avatar_path)}
                  size="lg"
                  square={a.kind === 'organization'}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-xl font-extrabold uppercase italic leading-none tracking-tight group-hover:underline">
                    {a.display_name}
                  </p>
                  <p className="mt-1 truncate text-sm text-ink/65">
                    @{a.handle}
                    {a.organization && `, ${ORG_KIND_LABELS[a.organization.kind]}`}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {a.profile?.person_roles.map((r) => (
                      <span
                        key={r.role}
                        className={cx(
                          'rounded-full px-2 py-0.5 text-[11px] font-bold capitalize',
                          ROLE_TONE[r.role] ?? 'bg-ink/5 text-ink/70',
                        )}
                      >
                        {r.role === 'player' && position ? POSITION_LABELS[position] : r.role}
                      </span>
                    ))}
                    {city && (
                      <span className="inline-flex items-center gap-0.5 text-xs text-ink/65">
                        <MapPin className="size-3" aria-hidden /> {city}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    ) : null
  } else if (tab === 'teams') {
    let query = activePlayersOnly(
      supabase.from('teams').select(TEAM_CARD_SELECT).neq('kind', 'pickup').limit(40),
    )
    if (q) query = query.ilike('name', `%${q}%`)
    const { data } = await query
    results = data?.length ? (
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {data.map((t) => (
          <li key={t.id}>
            <TeamCard team={t} />
          </li>
        ))}
      </ul>
    ) : null
  } else {
    let query = withNextFixture(supabase.from('competition_editions').select(EDITION_CARD_SELECT).limit(30))
    if (q) query = query.ilike('competition.name', `%${q}%`)
    const { data } = await query
    results = data?.length ? (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((e) => (
          <EditionCard key={e.id} e={e} teamCount={e.entries?.[0]?.count ?? 0} />
        ))}
      </div>
    ) : null
  }

  return (
    <div>
      <section className="relative overflow-hidden bg-ink text-white">
        {/* centre circle of a pitch, cropped by the bottom edge */}
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-72 left-1/2 size-[36rem] -translate-x-1/2 rounded-full border-[3px] border-white/[0.07]"
        />
        <div className="relative mx-auto max-w-6xl px-4 pb-6 pt-10 sm:px-6">
          <h1 className="font-display text-5xl font-extrabold uppercase italic leading-[0.9] tracking-tight sm:text-6xl">
            Discover
          </h1>
          <p className="mt-3 max-w-md text-white/75">{current.blurb}</p>
          <form role="search" className="mt-5 flex gap-2">
            <input type="hidden" name="tab" value={tab} />
            {role && <input type="hidden" name="role" value={role} />}
            <label htmlFor="discover-q" className="sr-only">
              Search {tab}
            </label>
            <input
              id="discover-q"
              name="q"
              defaultValue={q}
              placeholder={`Search ${tab}`}
              className="h-12 w-full max-w-md rounded-xl bg-white px-4 text-[#0c0d10] outline-none ring-2 ring-transparent placeholder:text-[#0c0d10]/55 focus:ring-volt"
            />
          </form>
          <nav aria-label="Discover sections" className="mt-6 flex gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <Link
                key={t.key}
                href={link({ tab: t.key, role: undefined })}
                aria-current={tab === t.key ? 'page' : undefined}
                className={cx(
                  'shrink-0 rounded-full px-4 py-2 font-display text-[15px] font-bold uppercase tracking-wide',
                  tab === t.key
                    ? 'bg-volt text-[#0c0d10]'
                    : 'text-white/75 hover:bg-white/10 hover:text-white',
                )}
              >
                {t.label}
              </Link>
            ))}
          </nav>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        {tab === 'people' && (
          <div className="mb-6 flex flex-wrap gap-1.5" aria-label="Filter by role">
            <Link
              href={link({ role: undefined })}
              className={cx(
                'rounded-full px-3 py-1 text-sm font-semibold',
                !role ? 'bg-ink text-white' : 'bg-ink/5 hover:bg-ink/10',
              )}
            >
              Everyone
            </Link>
            {ROLES.map((r) => (
              <Link
                key={r}
                href={link({ role: r })}
                className={cx(
                  'rounded-full px-3 py-1 text-sm font-semibold',
                  role === r ? 'bg-ink text-white' : 'bg-ink/5 hover:bg-ink/10',
                )}
              >
                {ROLE_PLURAL[r]}
              </Link>
            ))}
          </div>
        )}
        {results ?? (
          <EmptyState title="Nothing found" hint={q ? 'Try a different search.' : 'Nothing here yet.'} />
        )}
      </div>
    </div>
  )
}
