import 'server-only'
import { headers } from 'next/headers'
import { env } from './env'

/**
 * Public origin for links people copy and share (invite links, QR codes).
 *
 * On our own domain (or localhost) it is the address the visitor is on, so the
 * link always matches the domain in use, even if NEXT_PUBLIC_SITE_URL is stale.
 * On a *.vercel.app address (the default deployment URL, previews) it is the
 * configured NEXT_PUBLIC_SITE_URL, so shared links use the real domain.
 * Auth e-mail links deliberately stay on NEXT_PUBLIC_SITE_URL: a Host header
 * must never decide where a sign-in link points.
 */
export async function siteOrigin(): Promise<string> {
  const h = await headers()
  const host = (h.get('x-forwarded-host') ?? h.get('host') ?? '').split(',')[0]!.trim().toLowerCase()
  if (!host || host.endsWith('.vercel.app')) return env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/.test(host)) return env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host)
  const proto = h.get('x-forwarded-proto')?.split(',')[0]!.trim() ?? (local ? 'http' : 'https')
  return `${proto === 'http' && !local ? 'https' : proto}://${host}`
}
