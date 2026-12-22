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
import { getEditionBySlug, getMyStaffRole } from '@/features/competitions/queries'
import { ButtonLink } from '@/ui/button'
import { TabNav } from '@/ui/client'
import { Fabric } from '@/ui/fabric'
import { fitWords, kitOf, printStyle } from '@/ui/kit'
import { Chip } from '@/ui/misc'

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
    ...(role === 'organizer' ? [{ href: `${base}/manage`, label: 'Manage' }] : []),
  ]
  return (
    <div>
      <header>
        <Fabric color={kitOf(e)}>
          <div className="mx-auto flex min-h-44 max-w-6xl items-end px-9 pb-6 pt-10 sm:min-h-60 sm:pb-8">
            <h1
              className="font-display font-black leading-[0.92] text-balance [overflow-wrap:anywhere]"
              style={{
                ...printStyle(kitOf(e), '0.12em'),
                fontSize: fitWords(
                  e.competition.name,
                  'min(100vw, 72rem) - 4.5rem',
                  'clamp(2.5rem, 9vw, 5.5rem)',
                ),
              }}
            >
              {e.competition.name}
            </h1>
          </div>
        </Fabric>
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <PhaseChip edition={e} />
                <Chip>{e.season_label}</Chip>
                <RegistrationChip edition={e} />
                {e.competition.org && (
                  <Link
                    href={`/org/${e.competition.org.actor.handle}`}
                    className="text-sm text-ink/75 hover:underline"
                  >
                    by {e.competition.org.actor.display_name}
                  </Link>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink/70">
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
                variant="primary"
                size="sm"
                className="self-start sm:self-auto"
              >
                <Settings className="size-4" aria-hidden /> Manage
              </ButtonLink>
            ) : (
              !role &&
              !e.concluded_at &&
              e.registration_open && (
                <ButtonLink
                  href={`${base}/request`}
                  variant="primary"
                  size="sm"
                  className="self-start sm:self-auto"
                >
                  <UserPlus className="size-4" aria-hidden /> Ask to join
                </ButtonLink>
              )
            )}
          </div>
          <div className="mt-6">
            <TabNav tabs={tabs} />
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</div>
    </div>
  )
}
