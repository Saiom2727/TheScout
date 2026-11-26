import type { Match, Tournament } from './types'

export function slugify(input: string) {
  const base = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${base || 'x'}-${suffix}`
}

/** Up to 3 initials for a badge when there is no logo. */
export function initials(name: string, short?: string | null) {
  if (short) return short.toUpperCase()
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase()
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

/** Black or white text, whichever reads better on the given hex colour. */
export function readableOn(hex: string) {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  return L > 0.4 ? '#0c0d10' : '#ffffff'
}

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const dateYearFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function formatDate(d: string | Date | null, withYear = false) {
  if (!d) return 'TBD'
  const date = typeof d === 'string' ? new Date(d) : d
  return (withYear ? dateYearFmt : dateFmt).format(date)
}

export function formatDateRange(start: string | null, end: string | null) {
  if (!start && !end) return 'Dates TBD'
  if (start && !end) return `From ${formatDate(start, true)}`
  if (!start && end) return `Until ${formatDate(end, true)}`
  if (start === end) return formatDate(start, true)
  return `${formatDate(start)} – ${formatDate(end, true)}`
}

export type TournamentPhase = 'upcoming' | 'live' | 'completed'

export function tournamentPhase(t: Pick<Tournament, 'start_date' | 'end_date'>): TournamentPhase {
  const today = new Date().toISOString().slice(0, 10)
  if (t.end_date && t.end_date < today) return 'completed'
  if (t.start_date && t.start_date <= today) return 'live'
  return 'upcoming'
}

export function matchWinner(m: Pick<Match, 'status' | 'home_score' | 'away_score' | 'home_penalties' | 'away_penalties'>) {
  if (m.status !== 'finished') return null
  if (m.home_score !== m.away_score) return m.home_score > m.away_score ? 'home' : 'away'
  if (m.home_penalties != null && m.away_penalties != null && m.home_penalties !== m.away_penalties) {
    return m.home_penalties > m.away_penalties ? 'home' : 'away'
  }
  return 'draw'
}
