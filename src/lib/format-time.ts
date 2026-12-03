/** Plain date/time formatting: safe in server and client components. */
export type Mode = 'datetime' | 'time' | 'day' | 'date' | 'ago'

export function formatTime(iso: string | null, mode: Mode, timeZone?: string, now = Date.now()) {
  if (!iso) return 'TBD'
  if (mode === 'ago') {
    const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
    if (s < 60) return 'now'
    if (s < 3600) return `${Math.floor(s / 60)}m`
    if (s < 86_400) return `${Math.floor(s / 3600)}h`
    if (s < 7 * 86_400) return `${Math.floor(s / 86_400)}d`
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone }).format(
      new Date(iso),
    )
  }
  const opts: Intl.DateTimeFormatOptions =
    mode === 'time'
      ? { hour: '2-digit', minute: '2-digit' }
      : mode === 'day'
        ? { weekday: 'short', day: 'numeric', month: 'short' }
        : mode === 'date'
          ? { day: 'numeric', month: 'short', year: 'numeric' }
          : { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
  return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone }).format(new Date(iso))
}
