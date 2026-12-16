type Scored = { home_score: number; away_score: number }

/**
 * The match on the landing page scoreboard: a live one if there is one,
 * otherwise the latest result with goals in it, otherwise the latest result.
 * Both lists are newest first.
 */
export function pickFeatured<T extends Scored>(live: T[], results: T[]): T | null {
  return live[0] ?? results.find((m) => m.home_score + m.away_score > 0) ?? results[0] ?? null
}

// Deliberately short: only words with no innocent use inside a name
// ("Scunthorpe" and "Kike" are fine). Not a moderation system.
const SLURS = ['nigger', 'nigga', 'faggot']

/** False for names we won't promote on the front page, where nobody chose to look them up. */
export function isFrontPageSafe(...names: (string | null | undefined)[]) {
  return names.every((name) => {
    const letters = (name ?? '')
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[013@$]/g, (c) => ({ '0': 'o', '1': 'i', '3': 'e', '@': 'a', $: 's' })[c] ?? c)
      .replace(/[^a-z]/g, '')
    return !SLURS.some((s) => letters.includes(s))
  })
}
