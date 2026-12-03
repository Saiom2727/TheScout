import { ImageResponse } from 'next/og'

const SIZES = new Set([180, 192, 512])

/** App icons generated from code (no binary assets in the repo). */
export async function GET(_: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size: raw } = await params
  const size = Number(raw)
  if (!SIZES.has(size)) return new Response('Not found', { status: 404 })
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0c0d10',
        color: '#d4ff3a',
        fontSize: size * 0.42,
        fontWeight: 800,
        fontStyle: 'italic',
        letterSpacing: -size * 0.02,
      }}
    >
      TS
    </div>,
    { width: size, height: size, headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
  )
}
