/**
 * Kick-off times are stored in UTC together with the venue's IANA timezone.
 * These helpers convert a wall-clock "YYYY-MM-DDTHH:mm" (datetime-local) in a
 * given zone to UTC and back, correctly across daylight-saving changes.
 */

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

const partsFormatter = (tz: string) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })

function wallClock(date: Date, tz: string) {
  const p = Object.fromEntries(
    partsFormatter(tz)
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  )
  return { y: +p.year!, mo: +p.month!, d: +p.day!, h: +p.hour!, mi: +p.minute!, s: +p.second! }
}

/** Milliseconds the zone is ahead of UTC at `date`. */
function offsetMs(date: Date, tz: string) {
  const w = wallClock(date, tz)
  return Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) - Math.floor(date.getTime() / 1000) * 1000
}

/** "2026-03-29T01:30" in `tz` → ISO UTC string, or null if malformed. */
export function zonedLocalToUtc(local: string, tz: string): string | null {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
  if (!m || !isValidTimeZone(tz)) return null
  const naive = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!)
  let ts = naive - offsetMs(new Date(naive), tz)
  const corrected = naive - offsetMs(new Date(ts), tz)
  if (corrected !== ts) ts = corrected
  return new Date(ts).toISOString()
}

/** ISO UTC → "YYYY-MM-DDTHH:mm" wall clock in `tz` (for datetime-local inputs). */
export function utcToZonedLocal(iso: string | null, tz: string): string {
  if (!iso) return ''
  const w = wallClock(new Date(iso), tz)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${w.y}-${pad(w.mo)}-${pad(w.d)}T${pad(w.h)}:${pad(w.mi)}`
}

/** ISO date (YYYY-MM-DD) for `years` years before `now`. */
export function isoDateYearsAgo(years: number, now: Date = new Date()): string {
  const d = new Date(now)
  d.setUTCFullYear(d.getUTCFullYear() - years)
  return d.toISOString().slice(0, 10)
}
