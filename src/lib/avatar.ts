import { env } from '@/lib/env'

export const AVATAR_BUCKET = 'v2-avatars'

/** Public URL for a stored profile photo (null when there is none). */
export function avatarUrl(path: string | null | undefined): string | null {
  return path ? `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${AVATAR_BUCKET}/${path}` : null
}
