import { env } from '@/lib/env'

export const AVATAR_BUCKET = 'v2-avatars'

/** Public URL for a stored profile photo (null when there is none). */
export function avatarUrl(path: string | null | undefined): string | null {
  return path ? `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${AVATAR_BUCKET}/${path}` : null
}

/**
 * Team logos saved since 2026-12-19 are flat PNG tiles (crest on its chosen
 * background, see features/identity/logo.ts) and are shown edge to edge.
 * Older ones are WebP with transparency and keep their padded look.
 */
export function isTileLogo(pathOrUrl: string | null | undefined): boolean {
  return !!pathOrUrl && /\.png$/i.test(pathOrUrl)
}
