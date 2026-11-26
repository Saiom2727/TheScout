import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Shield } from 'lucide-react'
import { getTournamentBySlug, getTournamentTeams } from '@/lib/sports/queries'
import TeamBadge from '@/app/components/sports/TeamBadge'
import { EmptyState } from '@/app/components/sports/MatchCard'

export default async function TournamentTeamsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const t = await getTournamentBySlug(slug)
  if (!t) notFound()
  const teams = await getTournamentTeams(t.id)

  if (!teams.length) return <EmptyState icon={<Shield className="size-7" />} title="No teams yet" />

  const groups = new Map<string, typeof teams>()
  for (const x of teams) {
    const g = x.group_name ?? ''
    if (!groups.has(g)) groups.set(g, [])
    groups.get(g)!.push(x)
  }

  return (
    <div className="flex flex-col gap-8">
      {[...groups.entries()].map(([g, list]) => (
        <section key={g}>
          {g && <h2 className="section-title">Group {g}</h2>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {list.map(({ team }) => (
              <Link
                key={team.id}
                href={`/teams/${team.slug}`}
                className="card group flex flex-col items-center gap-3 overflow-hidden p-5 text-center transition-all hover:-translate-y-1"
                style={{ boxShadow: `inset 0 4px 0 ${team.primary_color}` }}
              >
                <TeamBadge name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="lg" />
                <span className="font-display text-lg font-extrabold uppercase leading-tight group-hover:underline">{team.name}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
