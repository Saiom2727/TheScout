import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowRight, Users } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { getTournamentBySlug, getTournamentMatches, getTournamentTeams, getViewer, TEAM_LITE } from '@/lib/sports/queries'
import { removeTeamFromTournament } from '@/app/actions/sports'
import type { TeamLite } from '@/lib/sports/types'
import TeamBadge from '@/app/components/sports/TeamBadge'
import MatchCard from '@/app/components/sports/MatchCard'
import ConfirmButton from '@/app/components/sports/ConfirmButton'
import { AddFixtureForm, AddTeamForm, DangerZone, GenerateFixturesForm, TournamentSettingsForm } from './forms'

export default async function ManageTournamentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [t, user] = await Promise.all([getTournamentBySlug(slug), getViewer()])
  if (!t) notFound()
  if (!user) redirect('/login')
  if (user.id !== t.host_id) redirect(`/tournaments/${slug}`)

  const supabase = await createClient()
  const [entries, matches, { data: myTeamsData }] = await Promise.all([
    getTournamentTeams(t.id),
    getTournamentMatches(t.id),
    supabase.from('teams').select(TEAM_LITE).eq('created_by', user.id).order('name'),
  ])
  const { data: rosterCounts } = entries.length
    ? await supabase
        .from('team_members')
        .select('team_id')
        .in('team_id', entries.map((e) => e.team.id))
        .eq('active', true)
        .eq('role', 'player')
    : { data: [] as { team_id: string }[] }
  const entered = new Set(entries.map((e) => e.team.id))
  const myTeams = ((myTeamsData ?? []) as TeamLite[]).filter((x) => !entered.has(x.id))
  const players = new Map<string, number>()
  for (const r of rosterCounts ?? []) players.set(r.team_id, (players.get(r.team_id) ?? 0) + 1)
  const groups = [...new Set(entries.map((e) => e.group_name).filter(Boolean))] as string[]

  const steps = [
    { n: 1, label: 'Teams', done: entries.length >= 2 },
    { n: 2, label: 'Players', done: entries.length > 0 && entries.every((e) => (players.get(e.team.id) ?? 0) > 0) },
    { n: 3, label: 'Fixtures', done: matches.length > 0 },
    { n: 4, label: 'Results', done: matches.some((m) => m.status === 'finished') },
  ]

  return (
    <div className="flex flex-col gap-10">
      {/* progress */}
      <ol className="grid grid-cols-4 gap-2">
        {steps.map((s) => (
          <li key={s.n} className={`rounded-2xl p-3 sm:p-4 ${s.done ? 'bg-volt' : 'bg-white ring-1 ring-ink/5'}`}>
            <div className="font-display text-2xl font-extrabold italic leading-none sm:text-3xl">{s.done ? '✓' : s.n}</div>
            <div className="mt-1 text-[11px] font-bold uppercase tracking-wider sm:text-xs">{s.label}</div>
          </li>
        ))}
      </ol>

      {/* Teams */}
      <section id="teams" className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div>
          <h2 className="section-title">Teams <span className="text-ink/30">{entries.length}</span></h2>
          {entries.length === 0 ? (
            <p className="card p-6 text-sm text-ink/50">No teams yet. Add the first one →</p>
          ) : (
            <ul className="card divide-y divide-ink/5">
              {entries.map(({ team, group_name }) => {
                const count = players.get(team.id) ?? 0
                return (
                  <li key={team.id} className="flex items-center gap-3 p-3 sm:p-4">
                    <TeamBadge name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{team.name}</div>
                      <div className="flex items-center gap-2 text-xs text-ink/50">
                        {group_name && <span className="chip bg-ink/5 px-2 py-0.5 text-ink/60">Grp {group_name}</span>}
                        <span className={`inline-flex items-center gap-1 ${count === 0 ? 'font-semibold text-live' : ''}`}>
                          <Users className="size-3.5" /> {count} players
                        </span>
                      </div>
                    </div>
                    <Link href={`/teams/${team.slug}/manage`} className="btn-secondary px-4 py-2 text-sm">
                      Roster <ArrowRight className="size-4" />
                    </Link>
                    <ConfirmButton
                      action={removeTeamFromTournament.bind(null, t.id, team.id)}
                      confirm={`Remove ${team.name} from this tournament? Their matches stay.`}
                      label="Remove"
                    />
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <AddTeamForm tournamentId={t.id} myTeams={myTeams} usesGroups={t.format === 'groups'} groups={groups} />
      </section>

      {/* Fixtures */}
      <section id="fixtures" className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div>
          <h2 className="section-title">Fixtures <span className="text-ink/30">{matches.length}</span></h2>
          {matches.length === 0 ? (
            <p className="card p-6 text-sm text-ink/50">
              No fixtures yet. Generate a full round-robin schedule in one click, or add matches one by one.
            </p>
          ) : (
            <>
              <p className="mb-3 text-sm text-ink/50">Tap a match to go live, log goals and cards, or set the final score.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {matches.map((m) => <MatchCard key={m.id} match={m} />)}
              </div>
            </>
          )}
        </div>
        <div className="flex flex-col gap-4">
          {matches.length === 0 && entries.length >= 2 && <GenerateFixturesForm tournamentId={t.id} />}
          {entries.length >= 2 && <AddFixtureForm tournamentId={t.id} teams={entries.map((e) => e.team)} />}
        </div>
      </section>

      {/* Settings */}
      <section id="settings" className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div>
          <h2 className="section-title">Settings</h2>
          <TournamentSettingsForm t={t} />
        </div>
        <div className="lg:pt-12">
          <DangerZone id={t.id} name={t.name} />
        </div>
      </section>
    </div>
  )
}
