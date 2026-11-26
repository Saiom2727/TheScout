import { parsePublicEnv } from './env-schema'

/**
 * Validated public environment. NEXT_PUBLIC_* values must be referenced
 * literally so Next can inline them into the browser bundle.
 */
export const env = parsePublicEnv({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
})

/** Postgres schema that holds all V2 tables (see OPEN_DECISIONS D-21). */
export const DB_SCHEMA = 'v2' as const
