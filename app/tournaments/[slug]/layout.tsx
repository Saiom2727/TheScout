import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { CalendarDays, MapPin, Settings } from 'lucide-react'
import { getTournamentBySlug, getViewer } from '@/lib/sports/queries'
import { formatDateRange } from '@/lib/sports/format'
import TeamBadge from '@/app/components/sports/TeamBadge'
import TabNav from '@/app/components/sports/TabNav'
import { PhaseChip } from '@/app/components/sports/TournamentCard'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const t = await getTournamentBySlug(slug)
  return { title: t?.name ?? 'Tournament', description: t?.description ?? undefined }
}

export default async function TournamentLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const [t, user] = await Promise.all([getTournamentBySlug(slug), getViewer()])
  if (!t) notFound()
  const isHost = !!user && user.id === t.host_id
  const base = `/tournaments/${t.slug}`

  const tabs = [
    { href: base, label: 'Matches' },
    { href: `${base}/table`, label: 'Table' },
    { href: `${base}/stats`, label: 'Stats' },
    { href: `${base}/teams`, label: 'Teams' },
    ...(isHost ? [{ href: `${base}/manage`, label: 'Manage' }] : []),
  ]

  return (
    <div>
      <header className="relative overflow-hidden bg-ink text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{ background: `radial-gradient(60% 120% at 100% 0%, ${t.primary_color} 0%, transparent 70%)` }}
        />
        <div className="relative mx-auto max-w-6xl px-4 pb-4 pt-8 sm:px-6 sm:pt-12">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
            <TeamBadge name={t.name} logoUrl={t.logo_url} color={t.primary_color} size="xl" />
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <PhaseChip t={t} />
                <span className="chip bg-white/10 text-white/70">{t.sport}</span>
              </div>
              <h1 className="font-display text-4xl font-extrabold uppercase italic leading-[0.9] tracking-tight sm:text-6xl">
                {t.name}
              </h1>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/60">
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4" />{formatDateRange(t.start_date, t.end_date)}</span>
                {t.location && <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" />{t.location}</span>}
              </div>
            </div>
            {isHost && (
              <Link href={`${base}/manage`} className="btn-volt self-start px-5 py-2.5 text-sm sm:self-auto">
                <Settings className="size-4" /> Manage
              </Link>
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
