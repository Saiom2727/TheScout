import { IntentLink as Link } from '@/ui/link'
import { notFound } from 'next/navigation'
import { Shield } from 'lucide-react'
import { getEditionBySlug, getEntries } from '@/features/competitions/queries'
import { EmptyState, SectionTitle } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'

export default async function EditionTeamsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const e = await getEditionBySlug(slug)
  if (!e) notFound()
  const entries = await getEntries(e.id)
  if (!entries.length) return <EmptyState icon={<Shield className="size-6" />} title="No teams yet" />
  const groups = new Map<string, typeof entries>()
  for (const x of entries) groups.set(x.group_label ?? '', [...(groups.get(x.group_label ?? '') ?? []), x])
  return (
    <div className="flex flex-col gap-8">
      {[...groups.entries()].map(([g, list]) => (
        <section key={g}>
          {g && <SectionTitle>Group {g}</SectionTitle>}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {list.map(({ team }) => (
              <li key={team.id}>
                <Link
                  href={`/teams/${team.slug}`}
                  className="flex h-full flex-col items-center gap-3 rounded-3xl bg-white p-5 text-center ring-1 ring-ink/5 transition-transform hover:-translate-y-1"
                  style={{ boxShadow: `inset 0 4px 0 ${team.primary_color}` }}
                >
                  <TeamBadge
                    name={team.name}
                    shortName={team.short_name}
                    color={team.primary_color}
                    logoPath={team.logo_path}
                    size="lg"
                  />
                  <span className="font-display text-lg font-extrabold uppercase leading-tight">
                    {team.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
