import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { requireMe } from '@/lib/auth/viewer'
import { removeOrgMember } from '@/features/orgs/actions'
import { AddMemberForm, EditOrgForm } from '@/features/orgs/components'
import { getMyOrgRole, getOrgByHandle, getOrgMembers, roleCan } from '@/features/orgs/queries'
import { ActionButton } from '@/ui/client'
import { Avatar, PageHeading, SectionTitle } from '@/ui/misc'

export const metadata: Metadata = { title: 'Manage organisation' }

export default async function ManageOrgPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  const me = await requireMe(`/org/${handle}/manage`)
  const org = await getOrgByHandle(handle)
  if (!org) notFound()
  const role = await getMyOrgRole(org.id)
  if (!roleCan(role, 'editProfile') && !roleCan(role, 'manageAdmins')) redirect(`/org/${handle}`)
  const members = await getOrgMembers(org.id)

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <Link
        href={`/org/${handle}`}
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink/70 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> Back to {org.actor.display_name}
      </Link>
      <PageHeading title="Manage" kicker={org.actor.display_name} />
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        <section>
          <SectionTitle>Details</SectionTitle>
          <EditOrgForm
            org={{
              id: org.id,
              actorId: org.actor.id,
              name: org.actor.display_name,
              bio: org.actor.bio,
              city: org.city,
              country: org.country,
              founded_year: org.founded_year,
              primary_color: org.primary_color,
            }}
          />
        </section>
        <section>
          <SectionTitle count={members.length}>Admins & roles</SectionTitle>
          <ul className="mb-6 flex flex-col divide-y divide-ink/5 rounded-2xl bg-white ring-1 ring-ink/5">
            {members.map((m) => (
              <li key={m.profile_id} className="flex items-center gap-3 p-3">
                <Avatar name={m.profile.actor.display_name} color={m.profile.actor.avatar_color} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{m.profile.actor.display_name}</p>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink/65">{m.role}</p>
                </div>
                {m.profile_id !== me.id && (
                  <ActionButton
                    action={removeOrgMember.bind(null, org.id, m.profile_id)}
                    confirm={`Remove @${m.profile.actor.handle} from ${org.actor.display_name}?`}
                    className="rounded-full px-3 py-1.5 text-sm font-semibold text-live hover:bg-live/10"
                  >
                    Remove
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
          {roleCan(role, 'manageAdmins') && <AddMemberForm orgId={org.id} canAddOwners={role === 'owner'} />}
        </section>
      </div>
    </div>
  )
}
