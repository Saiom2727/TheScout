import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { avatarUrl } from '@/lib/avatar'
import { createClient } from '@/lib/supabase/server'

export type Viewer = { id: string; email: string | null }

export type Me = {
  id: string
  actorId: string
  handle: string
  displayName: string
  avatarColor: string
  avatarUrl: string | null
}

/**
 * The signed-in user for this request, or null. Uses getClaims(), which
 * verifies the JWT's signature (locally with asymmetric signing keys, else
 * via Supabase Auth); never trust getSession() for authorisation. Cached per
 * request.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (error || !claims?.sub) return null
  return { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : null }
})

/** The signed-in user's V2 profile (null if not signed in or not onboarded). */
export const getMe = cache(async (): Promise<Me | null> => {
  const viewer = await getViewer()
  if (!viewer) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('profiles')
    .select(
      'id, actor:actors!profiles_actor_id_fkey!inner(id, handle, display_name, avatar_color, avatar_path)',
    )
    .eq('id', viewer.id)
    .maybeSingle()
  if (!data) return null
  return {
    id: data.id,
    actorId: data.actor.id,
    handle: data.actor.handle,
    displayName: data.actor.display_name,
    avatarColor: data.actor.avatar_color,
    avatarUrl: avatarUrl(data.actor.avatar_path),
  }
})

/** Use in protected pages and actions. Redirects to log-in, then back. */
export async function requireViewer(returnTo: string): Promise<Viewer> {
  const viewer = await getViewer()
  if (!viewer) redirect(`/log-in?next=${encodeURIComponent(returnTo)}`)
  return viewer
}

/** Signed in AND onboarded; otherwise redirects to log-in or onboarding. */
export async function requireMe(returnTo: string): Promise<Me> {
  await requireViewer(returnTo)
  const me = await getMe()
  if (!me) redirect(`/onboarding?next=${encodeURIComponent(returnTo)}`)
  return me
}
