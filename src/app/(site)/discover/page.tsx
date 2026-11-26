import type { Metadata } from 'next'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { EditionCard } from '@/features/competitions/edition-card'
import { ORG_KIND_LABELS } from '@/features/orgs/queries'
import { cx } from '@/ui/cx'
import { Avatar, Chip, EmptyState, PageHeading } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'

export const metadata: Metadata = { title: 'Discover' }

const TABS = [
  { key: 'people', label: 'People' },
  { key: 'clubs', label: 'Clubs' },
  { key: 'teams', label: 'Teams' },
  { key: 'tournaments', label: 'Tournaments' },
] as const
type Tab = (typeof TABS)[number]['key']
const ROLES = ['player', 'coach', 'referee', 'scout'] as const
const ROLE_PLURAL = { player: 'Players', coach: 'Coaches', referee: 'Referees', scout: 'Scouts' } as const

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string; role?: string }>
}) {
  const params = await searchParams
  const tab: Tab = TABS.some((t) => t.key === params.tab) ? (params.tab as Tab) : 'people'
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
        'id, kind, handle, display_name, avatar_color, bio, organization:organizations(kind, city), profile:profiles!profiles_actor_id_fkey(city, primary_position, person_roles(role))',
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
      <ul className="grid gap-3 sm:grid-cols-2">
        {rows.map((a) => (
          <li key={a.id}>
            <Link
              href={a.kind === 'person' ? `/u/${a.handle}` : `/org/${a.handle}`}
              className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-ink/5 hover:ring-ink/20"
            >
              <Avatar
                name={a.display_name}
                color={a.avatar_color}
                size="lg"
                square={a.kind === 'organization'}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{a.display_name}</p>
                <p className="truncate text-sm text-ink/65">
                  @{a.handle}
                  {a.organization && ` · ${ORG_KIND_LABELS[a.organization.kind]}`}
                  {(a.profile?.city ?? a.organization?.city) &&
                    ` · ${a.profile?.city ?? a.organization?.city}`}
                </p>
                {a.profile && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {a.profile.person_roles.map((r) => (
                      <Chip key={r.role}>{r.role}</Chip>
                    ))}
                  </div>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    ) : null
  } else if (tab === 'teams') {
    let query = supabase
      .from('teams')
      .select('id, slug, name, short_name, primary_color, city, age_group')
      .neq('kind', 'pickup')
      .limit(40)
    if (q) query = query.ilike('name', `%${q}%`)
    const { data } = await query
    results = data?.length ? (
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.map((t) => (
          <li key={t.id}>
            <Link
              href={`/teams/${t.slug}`}
              className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-ink/5 hover:ring-ink/20"
            >
              <TeamBadge name={t.name} shortName={t.short_name} color={t.primary_color} size="lg" />
              <div>
                <p className="font-semibold">{t.name}</p>
                <p className="text-sm text-ink/65">{[t.age_group, t.city].filter(Boolean).join(' · ')}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    ) : null
  } else {
    let query = supabase
      .from('competition_editions')
      .select(
        'id, slug, season_label, format, starts_on, ends_on, location, primary_color, competition:competitions!inner(name), entries(count)',
      )
      .limit(30)
    if (q) query = query.ilike('competition.name', `%${q}%`)
    const { data } = await query
    results = data?.length ? (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((e) => (
          <EditionCard key={e.id} e={e} teamCount={e.entries?.[0]?.count ?? 0} />
        ))}
      </div>
    ) : null
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <PageHeading title="Discover" />
      <nav aria-label="Discover sections" className="mb-5 flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={link({ tab: t.key, role: undefined })}
            aria-current={tab === t.key ? 'page' : undefined}
            className={cx(
              'rounded-full px-4 py-2 font-display text-[15px] font-bold uppercase tracking-wide',
              tab === t.key ? 'bg-ink text-white' : 'text-ink/70 hover:bg-ink/5',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <form role="search" className="mb-4 flex gap-2">
        <input type="hidden" name="tab" value={tab} />
        {role && <input type="hidden" name="role" value={role} />}
        <label htmlFor="discover-q" className="sr-only">
          Search {tab}
        </label>
        <input
          id="discover-q"
          name="q"
          defaultValue={q}
          placeholder={`Search ${tab}…`}
          className="h-12 w-full max-w-md rounded-xl border-2 border-ink/10 bg-white px-4 outline-none focus:border-ink"
        />
      </form>
      {tab === 'people' && (
        <div className="mb-6 flex flex-wrap gap-1.5" aria-label="Filter by role">
          <Link
            href={link({ role: undefined })}
            className={cx('rounded-full px-3 py-1 text-sm font-semibold', !role ? 'bg-volt' : 'bg-ink/5')}
          >
            Everyone
          </Link>
          {ROLES.map((r) => (
            <Link
              key={r}
              href={link({ role: r })}
              className={cx(
                'rounded-full px-3 py-1 text-sm font-semibold',
                role === r ? 'bg-volt' : 'bg-ink/5',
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
  )
}
