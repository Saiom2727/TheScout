import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/**
 * GET /api/health → { app: 'ok', db: 'ok' | 'error', detail? }
 * `db: error` usually means the `v2` schema is missing or not listed under
 * Supabase → Data API → Exposed schemas.
 */
export async function GET() {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('health')
  if (error) {
    return NextResponse.json({ app: 'ok', db: 'error', detail: error.code ?? 'unknown' }, { status: 503 })
  }
  return NextResponse.json({ app: 'ok', db: 'ok', schema: data })
}
