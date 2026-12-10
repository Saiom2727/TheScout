import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import { env } from '@/lib/env'
import { getConcludedSummary, getEditionBySlug } from '@/features/competitions/queries'
import { awardCard, isAwardKey } from '@/features/share/awards'
import { ShareStudio } from '@/features/share/studio'
import { PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Tournament card' }

export default async function ShareAwardPage({
  params,
}: {
  params: Promise<{ slug: string; award: string }>
}) {
  const { slug, award } = await params
  if (!isAwardKey(award)) notFound()
  const e = await getEditionBySlug(slug)
  if (!e || !e.concluded_at) notFound()
  const summary = await getConcludedSummary(e)
  const name = [e.competition.name, e.season_label].filter(Boolean).join(' ')
  const data = awardCard(award, summary, name, `${env.NEXT_PUBLIC_SITE_URL}/tournaments/${e.slug}`)
  if (!data) notFound()
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <Link
        href={`/tournaments/${e.slug}`}
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/70 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> Back to tournament
      </Link>
      <PageHeading title={data.title} kicker={name} />
      <ShareStudio data={data} fileName={`scout-${e.slug}-${award}`} />
    </div>
  )
}
