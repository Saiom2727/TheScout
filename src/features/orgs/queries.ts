import 'server-only'
import { cache } from 'react'
import { getMe } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'

export const getOrgByHandle = cache(async (handle: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('organizations')
    .select(
      'id, kind, sport, city, country, founded_year, primary_color, created_at, actor:actors!inner(id, handle, display_name, bio, avatar_color, verified_at)',
    )
    .eq('actor.handle', handle.toLowerCase())
    .maybeSingle()
  return data
})

export const getOrgMembers = cache(async (orgId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('organization_members')
    .select(
      'profile_id, role, profile:profiles!organization_members_profile_id_fkey!inner(actor:actors!profiles_actor_id_fkey!inner(handle, display_name, avatar_color))',
    )
    .eq('org_id', orgId)
    .order('created_at')
  return data ?? []
})

/** The viewer's role in an organisation, or null. */
export const getMyOrgRole = cache(async (orgId: string) => {
  const me = await getMe()
  if (!me) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('profile_id', me.id)
    .maybeSingle()
  return data?.role ?? null
})

export const getOrgTeams = cache(async (orgId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('teams')
    .select(
      'id, slug, name, short_name, primary_color, secondary_color, kit_pattern, logo_path, kind, age_group',
    )
    .eq('org_id', orgId)
    .order('name')
  return data ?? []
})

export const ORG_KIND_LABELS: Record<string, string> = {
  club: 'Club',
  college: 'College / University',
  academy: 'Academy',
  community: 'Community team',
  sponsor: 'Sponsor',
  league_operator: 'League organiser',
}

/** Which permissions a role grants (mirrors private.org_role_permissions). */
export const ROLE_CAN = {
  manageAdmins: ['owner', 'admin'],
  editProfile: ['owner', 'admin'],
  manageRoster: ['owner', 'admin', 'manager'],
  postAsOrg: ['owner', 'admin', 'manager', 'editor'],
} as const

export function roleCan(role: string | null, what: keyof typeof ROLE_CAN) {
  return !!role && (ROLE_CAN[what] as readonly string[]).includes(role)
}
