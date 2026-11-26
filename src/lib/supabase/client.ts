import { createBrowserClient } from '@supabase/ssr'
import { DB_SCHEMA, env } from '@/lib/env'
import type { Database } from './database.types'

/**
 * Browser Supabase client. Use only for reads and Realtime subscriptions;
 * all writes go through server actions (TECHNICAL_ARCHITECTURE.md §3).
 */
export function createClient() {
  return createBrowserClient<Database, typeof DB_SCHEMA>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { db: { schema: DB_SCHEMA } },
  )
}
