/**
 * Shapes the home "Latest results" feed so it stays calm (pure; no I/O).
 *
 * What social feeds do to avoid flooding, applied here:
 *  - Aggregation: a tournament finishing several matches in one session is
 *    one "round-up" post, not a wall of near-identical cards (Strava groups
 *    activities, Instagram/Facebook roll up "X and 4 others").
 *  - Relevance decides size: a match with photos, or one involving the
 *    viewer's teams or tournaments, is a full post; other results are
 *    compact rows in a round-up (per tournament, or "Friendlies").
 *  - Caught-up marker: a divider once the feed passes the recent window
 *    (Instagram's "You're all caught up").
 */

export const FEED_PAGE = 24
/** Matches of one tournament finished this close together form one round-up. */
export const ROUNDUP_WINDOW_MS = 12 * 3600_000
/** Results newer than this sit above the "caught up" divider. */
export const RECENT_MS = 7 * 86_400_000

export type FeedMatch = {
  id: string
  edition_id: string | null
  finalized_at: string
  photoCount: number
  /** Involves the viewer's teams or tournaments. */
  mine?: boolean
}

export type FeedItem<M extends FeedMatch> =
  | { kind: 'match'; key: string; at: string; match: M }
  | { kind: 'roundup'; key: string; at: string; editionId: string | null; matches: M[] }

/**
 * Turn finished matches (newest first) into feed posts. Matches without photos
 * that aren't the viewer's merge into one round-up per tournament (friendlies
 * share one) when finished within the window of the group's newest match; the
 * post sits where its newest match would.
 */
export function buildResultsFeed<M extends FeedMatch>(matches: M[]): FeedItem<M>[] {
  const items: FeedItem<M>[] = []
  const open = new Map<string, Extract<FeedItem<M>, { kind: 'roundup' }>>()
  for (const m of matches) {
    if (m.photoCount > 0 || m.mine) {
      items.push({ kind: 'match', key: m.id, at: m.finalized_at, match: m })
      continue
    }
    const groupKey = m.edition_id ?? 'friendlies'
    const group = open.get(groupKey)
    if (group && Date.parse(group.at) - Date.parse(m.finalized_at) <= ROUNDUP_WINDOW_MS) {
      group.matches.push(m)
      continue
    }
    const fresh = {
      kind: 'roundup' as const,
      key: m.id,
      at: m.finalized_at,
      editionId: m.edition_id,
      matches: [m],
    }
    open.set(groupKey, fresh)
    items.push(fresh)
  }
  // A "round-up" of one is just a match.
  return items.map((it) =>
    it.kind === 'roundup' && it.matches.length === 1
      ? { kind: 'match', key: it.key, at: it.at, match: it.matches[0]! }
      : it,
  )
}

/** Index of the first item older than the recent window (where the divider goes), or -1. */
export function caughtUpIndex(items: { at: string }[], now = Date.now()): number {
  const i = items.findIndex((it) => now - Date.parse(it.at) > RECENT_MS)
  return i <= 0 ? -1 : i
}
