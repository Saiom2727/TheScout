import { ImageResponse } from 'next/og'
import { getMatch } from '@/features/matches/queries'
import type { MatchStatus, TrustLevel } from '@/lib/sports/types'

export const alt = 'Match on The Scout'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// Same wording as the TrustBadge / StatusChip on match cards.
const TRUST: Record<TrustLevel, string> = {
  verified: 'Verified',
  confirmed: 'Confirmed',
  pending: 'Pending',
  disputed: 'Disputed',
  void: 'Void',
}
const STATUS: Record<MatchStatus, string> = {
  live: 'LIVE NOW',
  finished: 'Full time',
  postponed: 'Postponed',
  cancelled: 'Cancelled',
  scheduled: 'Upcoming',
}

/** WhatsApp / Instagram / X link preview for a match. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const m = /^[0-9a-f-]{36}$/i.test(id) ? await getMatch(id) : null
  const showScore = m && (m.status === 'live' || m.status === 'finished')
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#0c0d10',
        color: '#fff',
        padding: 64,
      }}
    >
      <div style={{ display: 'flex', color: '#d4ff3a', fontSize: 36, fontWeight: 800, fontStyle: 'italic' }}>
        THE SCOUT
      </div>
      {m ? (
        <div
          style={{
            display: 'flex',
            flex: 1,
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 24,
          }}
        >
          <div style={{ display: 'flex', fontSize: 30, color: 'rgba(255,255,255,0.7)' }}>
            {[m.edition?.competition.name, m.round_label].filter(Boolean).join(' · ') || 'Match'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 48, fontSize: 56, fontWeight: 800 }}>
            <span>{m.home.name}</span>
            <span style={{ fontSize: 130, color: '#d4ff3a' }}>
              {showScore ? `${m.home_score}–${m.away_score}` : 'vs'}
            </span>
            <span>{m.away.name}</span>
          </div>
          <div style={{ display: 'flex', fontSize: 30, color: 'rgba(255,255,255,0.7)' }}>
            {m.status === 'finished' ? `${STATUS.finished} · ${TRUST[m.trust]}` : STATUS[m.status]}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', fontSize: 60, fontWeight: 800 }}>
          Local football, verified.
        </div>
      )}
    </div>,
    size,
  )
}
