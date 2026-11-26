import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { getTeamBySlug, getTeamMembers, getViewer } from '@/lib/sports/queries'
import { removeMember, resolveClaim } from '@/app/actions/sports'
import ConfirmButton from '@/app/components/sports/ConfirmButton'
import TeamBadge from '@/app/components/sports/TeamBadge'
import { TeamForm } from '../../TeamForm'
import { AddMemberForm } from './AddMemberForm'

export default async function ManageTeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [team, user] = await Promise.all([getTeamBySlug(slug), getViewer()])
  if (!team) notFound()
  if (!user) redirect('/login')
  if (user.id !== team.created_by) redirect(`/teams/${slug}`)

  const members = await getTeamMembers(team.id)
  const players = members.filter((m) => m.role === 'player')
  const staff = members.filter((m) => m.role !== 'player')
  const claims = members.filter((m) => m.claim_profile_id)

  const supabase = await createClient()
  const { data: claimants } = claims.length
    ? await supabase.from('profiles').select('id, full_name').in('id', claims.map((c) => c.claim_profile_id!))
    : { data: [] as { id: string; full_name: string | null }[] }
  const claimantName = new Map((claimants ?? []).map((p) => [p.id, p.full_name ?? 'Someone']))
  const takenNumbers = players.map((p) => p.jersey_number).filter((n): n is number => n != null)

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <Link href={`/teams/${team.slug}`} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/60 hover:text-ink">
        <ChevronLeft className="size-4" /> Back to team page
      </Link>
      <div className="mb-8 flex items-center gap-4">
        <TeamBadge name={team.name} shortName={team.short_name} logoUrl={team.logo_url} color={team.primary_color} size="lg" />
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-ink/40">Manage</p>
          <h1 className="font-display text-4xl font-extrabold uppercase italic leading-none tracking-tight">{team.name}</h1>
        </div>
      </div>

      {claims.length > 0 && (
        <section className="mb-10 rounded-3xl bg-volt p-5">
          <h2 className="mb-3 font-display text-xl font-extrabold uppercase">Profile claims</h2>
          <ul className="flex flex-col gap-2">
            {claims.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3">
                <span className="flex-1 text-sm">
                  <Link href={`/profile/${c.claim_profile_id}`} className="font-bold underline">{claimantName.get(c.claim_profile_id!)}</Link>
                  {' '}says they are <b>{c.display_name}</b>
                </span>
                <ConfirmButton action={resolveClaim.bind(null, c.id, true)} label="Approve" className="btn-primary px-4 py-1.5 text-sm" />
                <ConfirmButton action={resolveClaim.bind(null, c.id, false)} label="Reject" className="btn-ghost" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-8">
          <RosterList title="Players" members={players} />
          <RosterList title="Coaches & staff" members={staff} />
        </div>
        <div className="flex flex-col gap-4">
          <AddMemberForm teamId={team.id} takenNumbers={takenNumbers} />
        </div>
      </div>

      <section className="mt-12">
        <h2 className="section-title">Team details</h2>
        <div className="max-w-2xl"><TeamForm team={team} /></div>
      </section>
    </div>
  )
}

function RosterList({ title, members }: { title: string; members: Awaited<ReturnType<typeof getTeamMembers>> }) {
  return (
    <section>
      <h2 className="section-title">{title} <span className="text-ink/30">{members.length}</span></h2>
      {members.length === 0 ? (
        <p className="card p-6 text-sm text-ink/50">Nobody yet. Add them with the form.</p>
      ) : (
        <ul className="card divide-y divide-ink/5">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 p-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink font-display text-lg font-extrabold italic text-white">
                {m.role === 'player' ? m.jersey_number ?? '–' : m.display_name[0]?.toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 truncate font-semibold">
                  {m.display_name}
                  {m.is_captain && <span className="chip bg-volt px-1.5 py-0 text-[10px] text-ink">C</span>}
                </div>
                <div className="text-xs text-ink/50">
                  {[m.position, m.staff_title, m.profile_id ? 'Linked to profile' : null].filter(Boolean).join(' · ') || (m.role === 'coach' ? 'Coach' : '')}
                </div>
              </div>
              <ConfirmButton
                action={removeMember.bind(null, m.id)}
                confirm={`Remove ${m.display_name} from the roster? Their past goals stay on record.`}
                label="Remove"
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
