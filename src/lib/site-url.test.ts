import { beforeEach, describe, expect, it, vi } from 'vitest'

let sent: Record<string, string> = {}
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (k: string) => sent[k.toLowerCase()] ?? null }),
}))
vi.mock('./env', () => ({ env: { NEXT_PUBLIC_SITE_URL: 'https://thescout.in/' } }))

import { siteOrigin } from './site-url'

describe('siteOrigin', () => {
  beforeEach(() => {
    sent = {}
  })

  it('uses the address the visitor is on, over https', async () => {
    sent = { host: 'thescout.in' }
    expect(await siteOrigin()).toBe('https://thescout.in')
    sent = { 'x-forwarded-host': 'www.thescout.in', 'x-forwarded-proto': 'https' }
    expect(await siteOrigin()).toBe('https://www.thescout.in')
  })

  it('keeps http for localhost', async () => {
    sent = { host: 'localhost:3000' }
    expect(await siteOrigin()).toBe('http://localhost:3000')
  })

  it('uses the configured site URL on a vercel.app address or an odd host', async () => {
    sent = { host: 'the-scout-two.vercel.app' }
    expect(await siteOrigin()).toBe('https://thescout.in')
    sent = { host: 'evil.com/path' }
    expect(await siteOrigin()).toBe('https://thescout.in')
    sent = {}
    expect(await siteOrigin()).toBe('https://thescout.in')
  })
})
