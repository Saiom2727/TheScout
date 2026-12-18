import { flags } from '@/lib/flags'
import type { Metadata } from 'next'
import { IntentLink as Link } from '@/ui/link'
import { notFound } from 'next/navigation'
import { MapPin, Settings } from 'lucide-react'
import { getMe } from '@/lib/auth/viewer'
import { readableOn } from '@/ui/color'
import { FollowButton } from '@/features/identity/components'
import { getFollowCounts, isFollowing } from '@/features/identity/queries'
import {
  getMyOrgRole,
  getOrgByHandle,
  getOrgMembers,
  getOrgTeams,
  ORG_KIND_LABELS,
  roleCan,
} from '@/features/orgs/queries'
import { FeedList } from '@/features/social/post-card'
import { getFeed } from '@/features/social/queries'
import { ButtonLink } from '@/ui/button'
import { Avatar, Chip, EmptyState, SectionTitle } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>
}): Promise<Metadata> {
  const { handle } = await params
  const org = await getOrgByHandle(handle)
  return { title: org ? org.actor.display_name : 'Not found' }
}

export default async function OrgPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  const org = await getOrgByHandle(handle)
  if (!org) notFound()
  const me = await getMe()
  const [role, counts, following, teams, members, posts] = await Promise.all([
    getMyOrgRole(org.id),
    getFollowCounts(org.actor.id),
    isFollowing(org.actor.id),
    getOrgTeams(org.id),
    getOrgMembers(org.id),
    getFeed({ scope: 'actor', actorId: org.actor.id }),
  ])
  const fg = readableOn(org.primary_color)

  return (
    <div>
      <header className="theme-fixed" style={{ background: org.primary_color, color: fg }}>
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-end sm:px-6">
          <Avatar
            name={org.actor.display_name}
            color={org.primary_color}
            size="xl"
            square
            className="ring-4 ring-white/30"
          />
          <div className="min-w-0 flex-1">
            <Chip tone="ink">{ORG_KIND_LABELS[org.kind]}</Chip>
            <h1 className="mt-2 font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight">
              {org.actor.display_name}
            </h1>
            <p className="mt-1 opacity-85">
              @{org.actor.handle} · {counts.followers} follower{counts.followers === 1 ? '' : 's'}
              {org.founded_year && ` · Est. ${org.founded_year}`}
            </p>
            {(org.city || org.country) && (
              <p className="mt-1 flex items-center gap-1.5 text-sm opacity-85">
                <MapPin className="size-4" aria-hidden /> {[org.city, org.country].filter(Boolean).join(', ')}
              </p>
            )}
            {org.actor.bio && <p className="mt-3 max-w-xl">{org.actor.bio}</p>}
          </div>
          <div className="flex gap-2">
            {flags.social && <FollowButton actorId={org.actor.id} following={following} signedIn={!!me} />}
            {roleCan(role, 'editProfile') || roleCan(role, 'manageAdmins') ? (
              <ButtonLink href={`/org/${org.actor.handle}/manage`} variant="secondary" size="sm">
                <Settings className="size-4" aria-hidden /> Manage
              </ButtonLink>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto grid grid-cols-1 max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {flags.social && (
          <section>
            <SectionTitle count={posts.length}>Posts & results</SectionTitle>
            {posts.length ? (
              <FeedList
                posts={posts}
                me={me}
                orgActorIds={roleCan(role, 'postAsOrg') ? [org.actor.id] : []}
              />
            ) : (
              <EmptyState title="Nothing posted yet" />
            )}
          </section>
        )}
        <aside className="flex flex-col gap-8">
          <section>
            <SectionTitle count={teams.length}>Teams</SectionTitle>
            <ul className="flex flex-col gap-2">
              {teams.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/teams/${t.slug}`}
                    className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink/5 hover:ring-ink/20"
                  >
                    <TeamBadge
                      name={t.name}
                      shortName={t.short_name}
                      color={t.primary_color}
                      logoPath={t.logo_path}
                      size="md"
                    />
                    <span className="font-semibold">{t.name}</span>
                    {t.age_group && <Chip className="ml-auto">{t.age_group}</Chip>}
                  </Link>
                </li>
              ))}
            </ul>
            {roleCan(role, 'manageRoster') && (
              <ButtonLink href={`/teams/new?org=${org.id}`} variant="secondary" size="sm" className="mt-3">
                Add a team
              </ButtonLink>
            )}
          </section>
          <section>
            <SectionTitle>Admins</SectionTitle>
            <ul className="flex flex-col gap-2">
              {members.map((m) => (
                <li key={m.profile_id}>
                  <Link
                    href={`/u/${m.profile.actor.handle}`}
                    className="flex items-center gap-3 hover:underline"
                  >
                    <Avatar
                      name={m.profile.actor.display_name}
                      color={m.profile.actor.avatar_color}
                      size="sm"
                    />
                    <span className="font-semibold">{m.profile.actor.display_name}</span>
                    <span className="ml-auto text-xs font-bold uppercase tracking-wider text-ink/65">
                      {m.role}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}
