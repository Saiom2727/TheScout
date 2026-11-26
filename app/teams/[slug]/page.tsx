import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { MapPin, Settings, Trophy } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { EVENT_SELECT, getTeamBySlug, getTeamMatches, getTeamMembers, getViewer } from '@/lib/sports/queries'
import { matchWinner, readableOn } from '@/lib/sports/format'
import { computePlayerStats } from '@/lib/sports/standings'
import { requestClaim } from '@/app/actions/sports'
import { POSITIONS, type MatchEvent, type TeamMember } from '@/lib/sports/types'
import TeamBadge from '@/app/components/sports/TeamBadge'
import MatchCard from '@/app/components/sports/MatchCard'
import ConfirmButton from '@/app/components/sports/ConfirmButton'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const team = await getTeamBySlug(slug)
  return { title: team?.name ?? 'Team', description: team?.bio ?? undefined }
}

const POSITION_LABEL: Record<string, string> = { GK: 'Goalkeepers', DEF: 'Defenders', MID: 'Midfielders', FWD: 'Forwards' }

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const team = await getTeamBySlug(slug)
  if (!team) notFound()

  const supabase = await createClient()
  const [members, matches, user, { data: eventData }, { data: tData }] = await Promise.all([
    getTeamMembers(team.id),
    getTeamMatches(team.id),
    getViewer(),
    supabase.from('match_events').select(EVENT_SELECT).eq('team_id', team.id),
    supabase.from('tournament_teams').select('tournament:tournaments(slug, name, logo_url, primary_color)').eq('team_id', team.id),
  ])
  const isAdmin = !!user && user.id === team.created_by
  const tournaments = (tData ?? []).map((r) => r.tournament as unknown as { slug: string; name: string; logo_url: string | null; primary_color: string })

  const players = members.filter((m) => m.role === 'player')
  const staff = members.filter((m) => m.role !== 'player')
  const stats = new Map(computePlayerStats((eventData ?? []) as unknown as MatchEvent[], new Map()).map((s) => [s.memberId, s]))

  const finished = matches.filter((m) => m.status === 'finished')
  const record = { W: 0, D: 0, L: 0 }
  for (const m of finished) {
    const w = matchWinner(m)
    const side = m.home.id === team.id ? 'home' : 'away'
    if (w === 'draw') record.D++
    else if (w === side) record.W++
    else record.L++
  }
  const upcoming = matches.filter((m) => m.status === 'scheduled' || m.status === 'live').reverse().slice(0, 4)
  const recent = finished.slice(0, 6)

  const byPosition = new Map<string, TeamMember[]>()
  for (const p of players) {
    const key = POSITIONS.includes(p.position as (typeof POSITIONS)[number]) ? p.position! : 'Other'
    if (!byPosition.has(key)) byPosition.set(key, [])
    byPosition.get(key)!.push(p)
  }
  const positionOrder = [...POSITIONS, 'Other'].filter((k) => byPosition.has(k))
  const fg = readableOn(team.primary_color)

  return (
    <div>
      {/* Header */}
      <header className="relative overflow-hidden" style={{ background: team.primary_color, color: fg }}>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
        <div
          className="pointer-events-none absolute -right-10 top-1/2 -translate-y-1/2 select-none font-display text-[12rem] font-extrabold italic leading-none opacity-10 sm:text-[18rem]"
          aria-hidden
        >
          {team.short_name ?? team.name.slice(0, 3).toUpperCase()}
        </div>
        <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
            <TeamBadge name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="xl" className="shadow-xl ring-4 ring-white/20" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.25em] opacity-70">{team.sport}{team.founded_year ? ` · Est. ${team.founded_year}` : ''}</p>
              <h1 className="font-display text-5xl font-extrabold uppercase italic leading-[0.9] tracking-tight sm:text-7xl">{team.name}</h1>
              {team.city && <p className="mt-2 flex items-center gap-1.5 text-sm opacity-80"><MapPin className="size-4" />{team.city}</p>}
            </div>
            {isAdmin && (
              <Link href={`/teams/${team.slug}/manage`} className="btn-secondary self-start px-5 py-2.5 text-sm sm:self-auto">
                <Settings className="size-4" /> Manage team
              </Link>
            )}
          </div>

          {/* Instagram-style counters */}
          <dl className="mt-8 grid max-w-lg grid-cols-4 gap-2">
            {[
              ['Players', players.length],
              ['Won', record.W],
              ['Drawn', record.D],
              ['Lost', record.L],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-black/15 px-3 py-2 backdrop-blur-sm">
                <dd className="font-display text-3xl font-extrabold tabular-nums leading-none">{v}</dd>
                <dt className="text-[10px] font-bold uppercase tracking-widest opacity-70">{k}</dt>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-10">
          {team.bio && <p className="max-w-2xl whitespace-pre-line text-lg text-ink/70">{team.bio}</p>}

          {/* Squad */}
          <section>
            <h2 className="section-title">Squad <span className="text-ink/30">{players.length}</span></h2>
            {players.length === 0 ? (
              <p className="card p-6 text-sm text-ink/50">No players registered yet.</p>
            ) : (
              <div className="flex flex-col gap-6">
                {positionOrder.map((pos) => (
                  <div key={pos}>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-ink/40">{POSITION_LABEL[pos] ?? 'Squad'}</h3>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {byPosition.get(pos)!.map((p) => (
                        <PlayerCard key={p.id} p={p} color={team.primary_color} goals={stats.get(p.id)?.goals ?? 0} assists={stats.get(p.id)?.assists ?? 0} viewerId={user?.id ?? null} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Staff */}
          <section>
            <h2 className="section-title">Coaches & staff</h2>
            {staff.length === 0 ? (
              <p className="card p-6 text-sm text-ink/50">No staff listed.</p>
            ) : (
              <ul className="card divide-y divide-ink/5">
                {staff.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 p-4">
                    <span className="grid size-10 place-items-center rounded-full bg-ink font-display text-sm font-bold text-volt">
                      {s.display_name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <PersonName m={s} className="font-semibold" />
                      <div className="text-xs font-bold uppercase tracking-wider text-ink/40">{s.staff_title || (s.role === 'coach' ? 'Coach' : 'Staff')}</div>
                    </div>
                    <ClaimButton m={s} viewerId={user?.id ?? null} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-8">
          {tournaments.length > 0 && (
            <section>
              <h2 className="section-title text-xl"><Trophy className="size-5" /> Competing in</h2>
              <ul className="flex flex-col gap-2">
                {tournaments.map((t) => (
                  <li key={t.slug}>
                    <Link href={`/tournaments/${t.slug}`} className="card flex items-center gap-3 p-3 hover:border-ink/15">
                      <TeamBadge name={t.name} logoUrl={t.logo_url} color={t.primary_color} size="sm" />
                      <span className="truncate font-semibold">{t.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {upcoming.length > 0 && (
            <section>
              <h2 className="section-title text-xl">Next up</h2>
              <div className="flex flex-col gap-3">{upcoming.map((m) => <MatchCard key={m.id} match={m} showTournament />)}</div>
            </section>
          )}
          <section>
            <h2 className="section-title text-xl">Recent results</h2>
            {recent.length === 0 ? (
              <p className="text-sm text-ink/40">No results yet.</p>
            ) : (
              <div className="flex flex-col gap-3">{recent.map((m) => <MatchCard key={m.id} match={m} showTournament />)}</div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}

function PersonName({ m, className }: { m: TeamMember; className?: string }) {
  return m.profile_id ? (
    <Link href={`/profile/${m.profile_id}`} className={`${className} block truncate hover:underline`}>{m.display_name}</Link>
  ) : (
    <div className={`${className} truncate`}>{m.display_name}</div>
  )
}

function ClaimButton({ m, viewerId }: { m: TeamMember; viewerId: string | null }) {
  if (m.profile_id) return null
  if (m.claim_profile_id) {
    return m.claim_profile_id === viewerId ? <span className="chip bg-ink/5 text-ink/50">Claim pending</span> : null
  }
  if (!viewerId) return null
  return (
    <ConfirmButton
      action={requestClaim.bind(null, m.id)}
      confirm={`Is this you? We’ll ask the team admin to link “${m.display_name}” to your profile.`}
      label="This is me"
      className="btn-ghost px-2 py-1 text-xs"
    />
  )
}

function PlayerCard({ p, color, goals, assists, viewerId }: { p: TeamMember; color: string; goals: number; assists: number; viewerId: string | null }) {
  return (
    <div className="card group relative flex flex-col overflow-hidden">
      <div className="relative flex h-20 items-end px-4 pb-1" style={{ background: `linear-gradient(135deg, ${color}, ${color}cc)`, color: readableOn(color) }}>
        <span className="font-display text-6xl font-extrabold italic leading-none tabular-nums opacity-90">
          {p.jersey_number ?? '–'}
        </span>
        {p.is_captain && (
          <span className="absolute right-3 top-3 grid size-6 place-items-center rounded-full bg-volt font-display text-xs font-extrabold text-ink" title="Captain">C</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <PersonName m={p} className="text-[15px] font-bold leading-tight" />
        <div className="flex items-center gap-2 text-xs text-ink/50">
          {p.position && <span className="font-bold">{p.position}</span>}
          {(goals > 0 || assists > 0) && <span>{goals}G · {assists}A</span>}
        </div>
        <div className="mt-auto pt-1"><ClaimButton m={p} viewerId={viewerId} /></div>
      </div>
    </div>
  )
}
