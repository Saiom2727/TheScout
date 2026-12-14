import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { DB_SCHEMA, env } from '@/lib/env'
import type { Database } from './database.types'

/**
 * Refreshes the Supabase session cookie on every request.
 * Must return the response object it creates so refreshed cookies (and the
 * no-store headers that come with them) reach the browser.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient<Database, typeof DB_SCHEMA>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      db: { schema: DB_SCHEMA },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
          response = NextResponse.next({ request })
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options)
          // Responses that set auth cookies must never be cached by a CDN.
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
        },
      },
    },
  )

  // Do not put code between client creation and getClaims(): it refreshes an
  // expired session. getClaims() verifies the JWT signature locally when the
  // project uses asymmetric signing keys (no Auth round trip per request) and
  // falls back to asking Auth otherwise.
  await supabase.auth.getClaims()

  return response
}
