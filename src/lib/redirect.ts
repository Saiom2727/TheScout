/**
 * Returns `next` only if it is a same-site relative path, otherwise `fallback`.
 * Prevents open redirects through ?next=… parameters.
 */
export function safeNextPath(next: unknown, fallback = '/'): string {
  if (typeof next !== 'string' || next.length === 0 || next.length > 512) return fallback
  if (!next.startsWith('/')) return fallback
  // "//evil.com" and "/\evil.com" are protocol-relative in browsers
  if (next.startsWith('//') || next.startsWith('/\\')) return fallback
  // Reject anything that parses as a different origin
  try {
    const url = new URL(next, 'http://scout.local')
    if (url.origin !== 'http://scout.local') return fallback
    return url.pathname + url.search + url.hash
  } catch {
    return fallback
  }
}
