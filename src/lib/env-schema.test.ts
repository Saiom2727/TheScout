import { describe, expect, it } from 'vitest'
import { parsePublicEnv } from './env-schema'

const valid = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_0123456789abcdef',
}

describe('parsePublicEnv', () => {
  it('accepts a valid configuration and defaults the site URL', () => {
    expect(parsePublicEnv(valid)).toEqual({ ...valid, NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' })
  })

  it('treats an empty site URL as unset', () => {
    expect(parsePublicEnv({ ...valid, NEXT_PUBLIC_SITE_URL: '' }).NEXT_PUBLIC_SITE_URL).toBe(
      'http://localhost:3000',
    )
  })

  it('names every problem when misconfigured', () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: 'not a url' })).toThrowError(
      /NEXT_PUBLIC_SUPABASE_URL must be a URL[\s\S]*NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required/,
    )
  })
})
