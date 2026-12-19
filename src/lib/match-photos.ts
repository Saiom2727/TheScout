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

/**
 * Shape (width ÷ height) of a match's photos in the home feed: the album's first
 * photo, between square and 1.91:1 landscape. Every photo is cropped (centred)
 * to it.
 */
export function feedFrameRatio(width: number, height: number): number {
  return Math.min(1.91, Math.max(1, width / Math.max(1, height)))
}
