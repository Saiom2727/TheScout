import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type Viewer = { id: string; email: string | null }

/**
 * The signed-in user for this request, or null. Uses getUser(), which
 * validates the session with Supabase Auth (never trust getSession() for
 * authorisation). Cached per request.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return null
  return { id: data.user.id, email: data.user.email ?? null }
})

/** Use in protected pages and actions. Redirects to log-in, then back. */
export async function requireViewer(returnTo: string): Promise<Viewer> {
  const viewer = await getViewer()
  if (!viewer) redirect(`/log-in?next=${encodeURIComponent(returnTo)}`)
  return viewer
}
