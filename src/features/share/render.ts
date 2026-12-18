/**
 * Share-card renderer (browser canvas). Exports exact-size PNGs:
 *   story 1080×1920 (9:16) · feed 1080×1350 (4:5).
 * Photos are drawn from a local File (never uploaded, never cross-origin,
 * so the canvas is never tainted). Fonts are awaited before drawing (W5).
 */
import QRCode from 'qrcode'
import { scorerLines } from './scorers'

export type CardFormat = 'story' | 'feed'
export type CardTemplate = 'ink' | 'volt' | 'paper'
export type TrustLabel = 'Verified' | 'Confirmed' | 'Pending' | 'Disputed'

export type MatchCardData = {
  kind: 'match'
  competition: string
  round: string | null
  date: string
  home: { name: string; short: string; color: string; score: number }
  away: { name: string; short: string; color: string; score: number }
  pens: string | null
  scorers: { home: string[]; away: string[] }
  trust: TrustLabel
  url: string
}

export type PlayerCardData = {
  kind: 'player'
  name: string
  handle: string
  team: string | null
  stats: { label: string; value: number }[]
  filterLabel: string
  url: string
}

/** One award from a concluded tournament (champion, Golden Boot, best defence…). */
export type AwardCardData = {
  kind: 'award'
  tournament: string
  title: string
  headline: string
  sub: string | null
  badge: { short: string; color: string } | null
  stats: { label: string; value: number | string }[]
  url: string
}

export type CardData = MatchCardData | PlayerCardData | AwardCardData

export const SIZES: Record<CardFormat, { w: number; h: number }> = {
  story: { w: 1080, h: 1920 },
  feed: { w: 1080, h: 1350 },
}

const THEMES: Record<CardTemplate, { bg: string; fg: string; accent: string; muted: string }> = {
  ink: { bg: '#0c0d10', fg: '#ffffff', accent: '#d4ff3a', muted: 'rgba(255,255,255,0.7)' },
  volt: { bg: '#d4ff3a', fg: '#0c0d10', accent: '#0c0d10', muted: 'rgba(12,13,16,0.7)' },
  paper: { bg: '#f4f4ef', fg: '#0c0d10', accent: '#0c0d10', muted: 'rgba(12,13,16,0.65)' },
}

function fontFamilies() {
  const css = getComputedStyle(document.documentElement)
  const display = css.getPropertyValue('--font-barlow').trim() || 'sans-serif'
  const sans = css.getPropertyValue('--font-geist-sans').trim() || 'sans-serif'
  return { display, sans }
}

export async function ensureFonts() {
  const { display, sans } = fontFamilies()
  await Promise.all([
    document.fonts.load(`italic 800 96px ${display}`),
    document.fonts.load(`800 96px ${display}`),
    document.fonts.load(`600 40px ${sans}`),
  ]).catch(() => {})
}

/** Local photo → bitmap, EXIF-rotated and capped at 2160px (W4). */
export async function loadPhoto(file: File): Promise<ImageBitmap> {
  const raw = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, 2160 / Math.max(raw.width, raw.height))
  if (scale === 1) return raw
  const bmp = await createImageBitmap(raw, {
    resizeWidth: Math.round(raw.width * scale),
    resizeHeight: Math.round(raw.height * scale),
  })
  raw.close()
  return bmp
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: (px: number) => string,
  start: number,
) {
  let size = start
  ctx.font = font(size)
  while (ctx.measureText(text).width > maxWidth && size > 20) {
    size -= 4
    ctx.font = font(size)
  }
  return size
}

export async function renderCard(
  canvas: HTMLCanvasElement,
  data: CardData,
  opts: {
    format: CardFormat
    template: CardTemplate
    photo: ImageBitmap | null
    /** Where the photo sits when it overflows the card: 0 = left/top edge, 1 = right/bottom edge. */
    photoX: number
    photoY: number
    /** 1 = just covers the card; up to 3× closer. */
    zoom: number
  },
) {
  const { w, h } = SIZES[opts.format]
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const t = THEMES[opts.photo ? 'ink' : opts.template]
  const { display, sans } = fontFamilies()
  const D = (px: number, italic = true) => `${italic ? 'italic ' : ''}800 ${px}px ${display}`
  const S = (px: number, weight = 600) => `${weight} ${px}px ${sans}`
  const pad = 72

  // Background: template colour, or the user's photo (cover) under a dark gradient.
  ctx.fillStyle = t.bg
  ctx.fillRect(0, 0, w, h)
  if (opts.photo) {
    const p = opts.photo
    const scale = Math.max(w / p.width, h / p.height) * Math.max(1, opts.zoom)
    const dw = p.width * scale
    const dh = p.height * scale
    // Both axes can overflow (zoom, or a photo wider/taller than the card), so both can move.
    ctx.drawImage(p, (w - dw) * opts.photoX, (h - dh) * opts.photoY, dw, dh)
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, 'rgba(12,13,16,0.55)')
    g.addColorStop(0.45, 'rgba(12,13,16,0.25)')
    g.addColorStop(1, 'rgba(12,13,16,0.92)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }

  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = t.accent
  ctx.font = D(44)
  ctx.fillText('THE SCOUT', pad, pad + 40)

  if (data.kind === 'match') {
    ctx.fillStyle = t.muted
    ctx.font = S(36)
    ctx.fillText([data.competition, data.round].filter(Boolean).join(' · ').toUpperCase(), pad, pad + 110)

    const mid = opts.format === 'story' ? h * 0.52 : h * 0.5
    // Team monograms
    const badge = (x: number, team: MatchCardData['home']) => {
      ctx.fillStyle = team.color
      ctx.beginPath()
      ctx.roundRect(x - 110, mid - 380, 220, 220, 44)
      ctx.fill()
      // A badge in (nearly) the background colour would vanish: outline it.
      if (Math.abs(luminance(team.color) - luminance(t.bg)) < 0.15) {
        ctx.strokeStyle = t.muted
        ctx.lineWidth = 6
        ctx.stroke()
      }
      ctx.fillStyle = luminance(team.color) > 0.4 ? '#0c0d10' : '#ffffff'
      ctx.font = D(96)
      ctx.textAlign = 'center'
      ctx.fillText(team.short.slice(0, 4), x, mid - 235)
    }
    badge(w * 0.25, data.home)
    badge(w * 0.75, data.away)

    ctx.fillStyle = t.fg
    ctx.textAlign = 'center'
    const namesBaseline = mid - 100
    for (const [x, team] of [
      [w * 0.25, data.home],
      [w * 0.75, data.away],
    ] as const) {
      fitText(ctx, team.name.toUpperCase(), w * 0.42, (px) => D(px, false), 56)
      ctx.fillText(team.name.toUpperCase(), x, namesBaseline)
    }
    // Score: placed from its measured height so it always clears the names,
    // and shrunk to fit the card width for long scores (e.g. 10–10).
    const score = `${data.home.score}–${data.away.score}`
    fitText(ctx, score, w - pad * 2, (px) => D(px), opts.format === 'story' ? 300 : 260)
    const scoreBaseline = namesBaseline + 56 + ctx.measureText(score).actualBoundingBoxAscent
    ctx.fillText(score, w / 2, scoreBaseline)
    let below = scoreBaseline
    if (data.pens) {
      ctx.font = S(40)
      ctx.fillStyle = t.muted
      below += 70
      ctx.fillText(`Pens ${data.pens}`, w / 2, below)
    }
    // Scorers: as many lines as fit above the footer; the rest become "+N more".
    ctx.fillStyle = t.muted
    const top = below + 90
    const bottom = h - pad - 170 - 40 // footer text + QR code
    const lineH = 48
    const fit = Math.max(1, Math.floor((bottom - top) / lineH) + 1)
    for (const [x, list] of [
      [w * 0.25, data.scorers.home],
      [w * 0.75, data.scorers.away],
    ] as const) {
      const shown = scorerLines(list, fit)
      shown.forEach((line, i) => {
        fitText(ctx, line, w * 0.46, (px) => S(px, 500), 34)
        ctx.fillText(line, x, top + i * lineH)
      })
    }
    ctx.textAlign = 'left'
    drawFooter(ctx, w, h, pad, t, data.date ? `FULL TIME · ${data.date}` : 'FULL TIME', data.trust, S, D)
  } else if (data.kind === 'award') {
    ctx.fillStyle = t.muted
    ctx.font = S(36)
    fitText(ctx, data.tournament.toUpperCase(), w - pad * 2, (px) => S(px), 36)
    ctx.fillText(data.tournament.toUpperCase(), pad, pad + 110)
    let y = opts.format === 'story' ? h * 0.3 : h * 0.22
    if (data.badge) {
      ctx.fillStyle = data.badge.color
      ctx.beginPath()
      ctx.roundRect(pad, y, 200, 200, 40)
      ctx.fill()
      ctx.fillStyle = luminance(data.badge.color) > 0.4 ? '#0c0d10' : '#ffffff'
      ctx.textAlign = 'center'
      fitText(ctx, data.badge.short.slice(0, 4), 170, (px) => D(px), 88)
      ctx.fillText(data.badge.short.slice(0, 4), pad + 100, y + 132)
      ctx.textAlign = 'left'
      y += 290
    } else {
      y += 120
    }
    // Award title as a pill in the accent colour.
    const label = data.title.toUpperCase()
    ctx.font = D(44, false)
    const lw = ctx.measureText(label).width + 56
    ctx.fillStyle = t.accent
    ctx.beginPath()
    ctx.roundRect(pad, y - 54, lw, 76, 38)
    ctx.fill()
    ctx.fillStyle = t.bg === '#0c0d10' || opts.photo ? '#0c0d10' : t.bg
    ctx.fillText(label, pad + 28, y + 2)
    y += 170
    ctx.fillStyle = t.fg
    fitText(ctx, data.headline.toUpperCase(), w - pad * 2, (px) => D(px), 140)
    ctx.fillText(data.headline.toUpperCase(), pad, y)
    if (data.sub) {
      ctx.font = S(40)
      ctx.fillStyle = t.muted
      fitText(ctx, data.sub, w - pad * 2, (px) => S(px), 40)
      ctx.fillText(data.sub, pad, y + 70)
    }
    if (data.stats.length) {
      const cw = (w - pad * 2) / data.stats.length
      data.stats.forEach((s, i) => {
        const x = pad + i * cw
        ctx.fillStyle = t.accent === '#d4ff3a' ? '#d4ff3a' : t.fg
        fitText(ctx, String(s.value), cw - 24, (px) => D(px), 170)
        ctx.fillText(String(s.value), x, y + 330)
        ctx.font = S(32, 700)
        ctx.fillStyle = t.muted
        fitText(ctx, s.label.toUpperCase(), cw - 24, (px) => S(px, 700), 32)
        ctx.fillText(s.label.toUpperCase(), x, y + 380)
      })
    }
    drawFooter(ctx, w, h, pad, t, 'TOURNAMENT AWARDS', 'Pending', S, D, true)
  } else {
    const top = opts.format === 'story' ? h * 0.42 : h * 0.3
    ctx.fillStyle = t.fg
    fitText(ctx, data.name.toUpperCase(), w - pad * 2, (px) => D(px), 150)
    ctx.fillText(data.name.toUpperCase(), pad, top)
    ctx.font = S(40)
    ctx.fillStyle = t.muted
    ctx.fillText(`@${data.handle}${data.team ? ` · ${data.team}` : ''}`, pad, top + 70)
    const cols = data.stats.length
    const cw = (w - pad * 2) / cols
    data.stats.forEach((s, i) => {
      const x = pad + i * cw
      ctx.fillStyle = t.accent === '#d4ff3a' ? '#d4ff3a' : t.fg
      ctx.font = D(170)
      ctx.fillText(String(s.value), x, top + 300)
      ctx.font = S(32, 700)
      ctx.fillStyle = t.muted
      ctx.fillText(s.label.toUpperCase(), x, top + 350)
    })
    drawFooter(ctx, w, h, pad, t, data.filterLabel.toUpperCase(), 'Pending', S, D, true)
  }

  // QR to the page (scan from a story to open the match/profile).
  const qr = document.createElement('canvas')
  await QRCode.toCanvas(qr, data.url, { margin: 1, width: 170, color: { dark: '#0c0d10', light: '#ffffff' } })
  ctx.drawImage(qr, w - pad - 170, h - pad - 170)
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pad: number,
  t: (typeof THEMES)[CardTemplate],
  line: string,
  trust: TrustLabel,
  S: (px: number, weight?: number) => string,
  D: (px: number, italic?: boolean) => string,
  hideTrust = false,
) {
  ctx.textAlign = 'left'
  ctx.fillStyle = t.muted
  ctx.font = S(32)
  ctx.fillText(line, pad, h - pad - 120)
  if (!hideTrust) {
    // Trust badge is always on result cards (I6).
    const label = trust.toUpperCase()
    ctx.font = D(40, false)
    const bw = ctx.measureText(label).width + 48
    ctx.fillStyle = trust === 'Verified' ? '#d4ff3a' : 'rgba(255,255,255,0.18)'
    ctx.beginPath()
    ctx.roundRect(pad, h - pad - 90, bw, 64, 32)
    ctx.fill()
    ctx.fillStyle = trust === 'Verified' ? '#0c0d10' : t.fg
    ctx.fillText(label, pad + 24, h - pad - 44)
  }
  ctx.fillStyle = t.muted
  ctx.font = S(28)
  ctx.fillText('thescout · scan for live stats', pad, h - pad)
  void w
}

function luminance(hex: string) {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}
