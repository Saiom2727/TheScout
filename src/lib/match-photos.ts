import { env } from '@/lib/env'

export const MATCH_PHOTO_BUCKET = 'v2-match-photos'
export const MAX_MATCH_PHOTOS = 30
export const MAX_CAPTION = 140

/** Behind-the-scenes album of a tournament. */
export const TOURNAMENT_PHOTO_BUCKET = 'v2-tournament-photos'
export const MAX_TOURNAMENT_PHOTOS = 60

/** Full-size and grid-thumbnail URLs for a stored match (or tournament) photo. */
export function matchPhotoUrls(
  path: string,
  bucket: string = MATCH_PHOTO_BUCKET,
): { full: string; thumb: string } {
  const base = `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/`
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
