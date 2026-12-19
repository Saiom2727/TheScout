import { env } from '@/lib/env'

export const MATCH_PHOTO_BUCKET = 'v2-match-photos'
export const MAX_MATCH_PHOTOS = 30
export const MAX_CAPTION = 140

/** Full-size and grid-thumbnail URLs for a stored match photo. */
export function matchPhotoUrls(path: string): { full: string; thumb: string } {
  const base = `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${MATCH_PHOTO_BUCKET}/`
  return { full: base + path, thumb: base + thumbPath(path) }
}

/** "<…>/1700000000000.webp" → "<…>/1700000000000-thumb.webp" */
export function thumbPath(path: string): string {
  return path.replace(/\.(webp|jpg)$/, '-thumb.$1')
}
