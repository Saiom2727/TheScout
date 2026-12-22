import { ImageResponse } from 'next/og'
import { matchKits, printOn } from '@/ui/kit'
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
  const [homeKit, awayKit] = m ? matchKits(m.home.primary_color, m.away.primary_color) : []
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#0b0b0c',
        color: '#fff',
      }}
    >
      {m && homeKit && awayKit ? (
        // Both shirts, with the names and scores printed on.
        <div style={{ display: 'flex', flex: 1 }}>
          {(
            [
              [m.home.name, m.home_score, homeKit],
              [m.away.name, m.away_score, awayKit],
            ] as const
          ).map(([name, score, kit], i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: 600,
                padding: '0 40px',
                background: kit,
                color: printOn(kit),
                textAlign: 'center',
                fontWeight: 800,
              }}
            >
              <span style={{ fontSize: name.length > 18 ? 40 : 54 }}>{name}</span>
              {showScore && <span style={{ fontSize: 300, lineHeight: 1.05 }}>{score}</span>}
            </div>
          ))}
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flex: 1,
            alignItems: 'center',
            padding: 64,
            fontSize: 60,
            fontWeight: 800,
          }}
        >
          Local football, verified.
        </div>
      )}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 100,
          padding: '0 64px',
          fontSize: 30,
        }}
      >
        <span style={{ color: 'rgba(255,255,255,0.8)' }}>
          {m
            ? [
                m.edition?.competition.name,
                m.round_label,
                m.status === 'finished' ? `${STATUS.finished}, ${TRUST[m.trust]}` : STATUS[m.status],
              ]
                .filter(Boolean)
                .join(' · ')
            : ''}
        </span>
        <span style={{ fontSize: 38, fontWeight: 800 }}>The Scout</span>
      </div>
    </div>,
    size,
  )
}
