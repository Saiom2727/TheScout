import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CalendarDays, Clock, MapPin, Settings, Shirt, UserPlus } from 'lucide-react'
import {
  clockTime,
  dateRange,
  PhaseChip,
  RegistrationChip,
  sideLabel,
} from '@/features/competitions/edition-card'
import { MAX_TEAMS_PER_PERSON } from '@/features/competitions/limits'
import { getEditionBySlug, getMyStaffRole, getMyTeamsInEdition } from '@/features/competitions/queries'
import { ButtonLink } from '@/ui/button'
import { TabNav } from '@/ui/client'
import { Chip } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const e = await getEditionBySlug(slug)
  return {
    title: e ? `${e.competition.name} ${e.season_label}` : 'Tournament',
    description: e?.description ?? undefined,
  }
}

export default async function EditionLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const e = await getEditionBySlug(slug)
  if (!e) notFound()
  const role = await getMyStaffRole(e.id)
  // Teams of mine already in: a person can enter up to MAX_TEAMS_PER_PERSON.
  const myEntered = role ? [] : await getMyTeamsInEdition(e.id)
  const base = `/tournaments/${e.slug}`
  const tabs = [
    { href: base, label: 'Matches' },
    ...(e.format === 'knockout'
      ? [{ href: `${base}/bracket`, label: 'Bracket' }]
      : [
          { href: `${base}/table`, label: 'Table' },
          ...(e.bracket_size ? [{ href: `${base}/bracket`, label: 'Knockouts' }] : []),
        ]),
    { href: `${base}/stats`, label: 'Stats' },
    { href: `${base}/teams`, label: 'Teams' },
    { href: `${base}/photos`, label: 'Photos' },
    ...(role === 'organizer' ? [{ href: `${base}/manage`, label: 'Manage' }] : []),
  ]
  return (
    <div>
      <header className="relative overflow-hidden bg-ink text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background: `radial-gradient(60% 120% at 100% 0%, ${e.primary_color} 0%, transparent 70%)`,
          }}
        />
        <div className="relative mx-auto max-w-6xl px-4 pb-4 pt-8 sm:px-6 sm:pt-12">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
            <TeamBadge
              name={e.competition.name}
              color={e.primary_color}
              logoPath={e.logo_path}
              size="xl"
              className="rounded-2xl ring-white/20"
            />
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <PhaseChip edition={e} />
                <Chip className="bg-white/10 text-white/85">{e.season_label}</Chip>
                <RegistrationChip
                  edition={e}
                  className={e.registration_open ? 'bg-volt text-ink' : 'bg-white/10 text-white/85'}
                />
                {e.competition.org && (
                  <Link
                    href={`/org/${e.competition.org.actor.handle}`}
                    className="text-sm text-white/85 hover:underline"
                  >
                    by {e.competition.org.actor.display_name}
                  </Link>
                )}
              </div>
              <h1 className="font-display text-4xl font-extrabold uppercase italic leading-[0.9] tracking-tight sm:text-6xl">
                {e.competition.name}
              </h1>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/75">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4" aria-hidden />
                  {dateRange(e.starts_on, e.ends_on)}
                </span>
                {clockTime(e.start_time) && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-4" aria-hidden />
                    Starts {clockTime(e.start_time)}
                  </span>
                )}
                {e.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-4" aria-hidden />
                    {e.location}
                  </span>
                )}
                {sideLabel(e.team_size) && (
                  <span className="inline-flex items-center gap-1.5">
                    <Shirt className="size-4" aria-hidden />
                    {sideLabel(e.team_size)}
                  </span>
                )}
              </div>
            </div>
            {role === 'organizer' ? (
              <ButtonLink
                href={`${base}/manage`}
                variant="volt"
                size="sm"
                className="self-start sm:self-auto"
              >
                <Settings className="size-4" aria-hidden /> Manage
              </ButtonLink>
            ) : (
              !role &&
              !e.concluded_at &&
              e.registration_open &&
              myEntered.length < MAX_TEAMS_PER_PERSON && (
                <ButtonLink
                  href={`${base}/request`}
                  variant="volt"
                  size="sm"
                  className="self-start sm:self-auto"
                >
                  <UserPlus className="size-4" aria-hidden />{' '}
                  {myEntered.length ? 'Enter another team' : 'Ask to join'}
                </ButtonLink>
              )
            )}
          </div>
          <div className="mt-8">
            <TabNav tabs={tabs} dark />
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</div>
    </div>
  )
}
