import type { Metadata } from 'next'
import { requireMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import { avatarUrl } from '@/lib/avatar'
import { ProfileForm } from '@/features/identity/components'
import { PhotoUpload } from '@/features/identity/photo-upload'
import { PageHeading } from '@/ui/misc'

export const metadata: Metadata = { title: 'Edit profile' }

export default async function EditProfilePage() {
  const me = await requireMe('/settings/profile')
  const supabase = await createClient()
  const { data } = await supabase
    .from('profiles')
    .select(
      'primary_position, city, country, person_roles(role), actor:actors!profiles_actor_id_fkey!inner(display_name, bio, avatar_color, avatar_path)',
    )
    .eq('id', me.id)
    .single()
  if (!data) throw new Error('Profile not found')
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <PageHeading title="Edit profile" kicker={`@${me.handle}`} />
      <PhotoUpload
        userId={me.id}
        name={data.actor.display_name}
        color={data.actor.avatar_color}
        current={avatarUrl(data.actor.avatar_path)}
      />
      <ProfileForm
        defaults={{
          display_name: data.actor.display_name,
          bio: data.actor.bio,
          avatar_color: data.actor.avatar_color,
          roles: data.person_roles.map((r) => r.role),
          position: data.primary_position,
          city: data.city,
          country: data.country,
        }}
      />
    </div>
  )
}
