/**
 * Share-card renderer (browser canvas). Exports exact-size PNGs:
 *   story 1080×1920 (9:16) · feed 1080×1350 (4:5).
 * Photos are drawn from a local File (never uploaded). Team logos come from
 * public storage, which sends `Access-Control-Allow-Origin: *`; they are
 * fetched as blobs (see loadLogos), so the canvas is never tainted and can
 * still be exported. Fonts are awaited before drawing (W5).
 */
import QRCode from 'qrcode'
import { isTileLogo } from '@/lib/avatar'
import { luminance } from '@/ui/color'
import { asKit, lettering, matchKits, PATTERNS, printOn, shirtName, trimOf, type Paint } from '@/ui/kit'
import { scorerLines } from './scorers'

export type CardFormat = 'story' | 'feed'
/** kit: the team's shirt fabric; ink and paper: plain black or white. */
export type CardTemplate = 'kit' | 'ink' | 'paper'
export type TrustLabel = 'Verified' | 'Confirmed' | 'Pending' | 'Disputed'

export type MatchCardData = {
  kind: 'match'
  competition: string
  round: string | null
  date: string
  home: { name: string; short: string; color: Paint; logo: string | null; score: number }
  away: { name: string; short: string; color: Paint; logo: string | null; score: number }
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
  /** Shirt number with the current team. */
  number: number | null
  /** The current team's shirt colour, or the player's own without a team. */
  color: Paint
  /** The current team's badge. */
  badge: CardBadge | null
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
  badge: CardBadge | null
  stats: { label: string; value: number | string }[]
  url: string
}

/** A team badge: the uploaded logo when there is one, else a coloured monogram. */
export type CardBadge = { short: string; color: Paint; logo: string | null }

export type CardData = MatchCardData | PlayerCardData | AwardCardData

export const SIZES: Record<CardFormat, { w: number; h: number }> = {
  story: { w: 1080, h: 1920 },
  feed: { w: 1080, h: 1350 },
}

const BLACK = '#0b0b0c'

function fontFamily() {
  return (
    getComputedStyle(document.documentElement).getPropertyValue('--font-inter-tight').trim() || 'sans-serif'
  )
}

export async function ensureFonts() {
  const family = fontFamily()
  await Promise.all([500, 700, 900].map((weight) => document.fonts.load(`${weight} 96px ${family}`))).catch(
    () => {},
  )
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

/** Logo URLs a card needs, so the studio can load them before drawing. */
export function cardLogos(data: CardData): string[] {
  const urls = data.kind === 'match' ? [data.home.logo, data.away.logo] : [data.badge?.logo ?? null]
  return urls.filter((u): u is string => !!u)
}

/**
 * Loads team logos as bitmaps. A logo that fails to load is left out, and the
 * card falls back to the monogram for that team.
 */
export async function loadLogos(urls: string[]): Promise<Map<string, ImageBitmap>> {
  const out = new Map<string, ImageBitmap>()
  await Promise.all(
    [...new Set(urls)].map(async (url) => {
      try {
        const res = await fetch(url, { mode: 'cors' })
        if (!res.ok) return
        out.set(url, await createImageBitmap(await res.blob()))
      } catch {
        /* monogram instead */
      }
    }),
  )
  return out
}

/**
 * A team badge in a size×size box at (x, y), like the TeamBadge component: a
 * flat logo tile edge to edge, an older transparent logo on a white tile (kept
 * whole), or the coloured monogram.
 */
function drawBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  badge: CardBadge,
  logos: Map<string, ImageBitmap>,
  bg: string,
  outline: string,
  font: (px: number) => string,
) {
  const logo = badge.logo ? logos.get(badge.logo) : undefined
  const tile = !!logo && isTileLogo(badge.logo)
  const radius = size * 0.02
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, size, size, radius)
  const color = asKit(badge.color).color
  ctx.fillStyle = logo ? '#ffffff' : color
  ctx.fill()
  if (!logo) {
    ctx.save()
    ctx.clip()
    drawPattern(ctx, badge.color, x, y, size, size)
    ctx.restore()
    ctx.beginPath()
    ctx.roundRect(x, y, size, size, radius)
  }
  if (tile) {
    ctx.save()
    ctx.clip()
    ctx.drawImage(logo, x, y, size, size)
    ctx.restore()
  }
  // A tile in (nearly) the background colour would vanish: outline it. (A logo
  // tile's colour isn't known here, so it always gets the outline.)
  if (tile || Math.abs(luminance(logo ? '#ffffff' : color) - luminance(bg)) < 0.15) {
    ctx.strokeStyle = outline
    ctx.lineWidth = 6
    ctx.stroke()
  }
  if (tile) {
    // Already drawn, under the outline.
  } else if (logo) {
    const inner = size * 0.84
    const scale = Math.min(inner / logo.width, inner / logo.height)
    const dw = logo.width * scale
    const dh = logo.height * scale
    ctx.drawImage(logo, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh)
  } else {
    const text = badge.short.slice(0, 4)
    const print = lettering(badge.color)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const px = fitText(ctx, text, size * 0.85, font, size * 0.44)
    if (print.plate) {
      const pw = Math.min(size, ctx.measureText(text).width + size * 0.12)
      ctx.fillStyle = print.plate
      ctx.fillRect(x + (size - pw) / 2, y + size / 2 - px * 0.55, pw, px * 1.1)
    }
    ctx.fillStyle = print.color
    ctx.fillText(text, x + size / 2, y + size / 2 + size * 0.03)
  }
  ctx.restore()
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

/** Height of the upper panel (shirt fabric, flat colour or photo); details go below it. */
const PANEL: Record<CardFormat, number> = { story: 1330, feed: 850 }
const PAD = 72

/**
 * Where the photo goes: a small framed card over the shirt on a player card,
 * the whole upper panel on match and award cards. The studio needs its size to
 * turn a drag into a photo position.
 */
export function photoBox(kind: CardData['kind'], format: CardFormat) {
  if (kind !== 'player') return { x: 0, y: 0, w: SIZES[format].w, h: PANEL[format] }
  return format === 'story' ? { x: PAD, y: 1090, w: 380, h: 475 } : { x: PAD, y: 705, w: 300, h: 375 }
}

function drawPhoto(
  ctx: CanvasRenderingContext2D,
  p: ImageBitmap,
  box: { x: number; y: number; w: number; h: number },
  at: { photoX: number; photoY: number; zoom: number },
) {
  const scale = Math.max(box.w / p.width, box.h / p.height) * Math.max(1, at.zoom)
  const dw = p.width * scale
  const dh = p.height * scale
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  // Both axes can overflow (zoom, or a photo wider/taller than the box), so both can move.
  ctx.drawImage(p, box.x + (box.w - dw) * at.photoX, box.y + (box.h - dh) * at.photoY, dw, dh)
  ctx.restore()
}

/** A kit's second colour over a box already filled with its main one (see PatternLayer). */
function drawPattern(
  ctx: CanvasRenderingContext2D,
  paint: Paint,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const { pattern, second } = asKit(paint)
  if (pattern === 'plain') return
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  if (pattern === 'checks') {
    const side = Math.max(w, h)
    ctx.translate(x + (w - side) / 2, y + (h - side) / 2)
    ctx.scale(side / 100, side / 100)
  } else {
    ctx.translate(x, y)
    ctx.scale(w / 100, h / 100)
  }
  ctx.fillStyle = second
  ctx.fill(new Path2D(PATTERNS[pattern].path))
  ctx.restore()
}

/** Shirt fabric under the lettering: team colour(s), side panels and mesh (see src/ui/fabric.tsx). */
function drawFabric(ctx: CanvasRenderingContext2D, w: number, h: number, color: Paint, away?: Paint) {
  ctx.fillStyle = asKit(color).color
  ctx.fillRect(0, 0, w, h)
  if (away) {
    ctx.fillStyle = asKit(away).color
    ctx.fillRect(w / 2, 0, w / 2, h)
    drawPattern(ctx, away, w / 2, 0, w / 2, h)
  }
  drawPattern(ctx, color, 0, 0, away ? w / 2 : w, h)
  for (const right of [false, true]) {
    ctx.save()
    if (right) {
      ctx.translate(w, 0)
      ctx.scale(-1, 1)
    }
    ctx.fillStyle = trimOf(right ? (away ?? color) : color)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(54, 0)
    ctx.bezierCurveTo(82, h * 0.4, 66, h * 0.7, 38, h)
    ctx.lineTo(0, h)
    ctx.fill()
    ctx.restore()
  }
  const mesh = document.createElement('canvas')
  mesh.width = mesh.height = 14
  const m = mesh.getContext('2d')!
  for (const [x, y, a] of [
    [4, 4, 0.2],
    [11, 11, 0.12],
  ] as const) {
    m.fillStyle = `rgba(0,0,0,${a})`
    m.beginPath()
    m.arc(x, y, 2.1, 0, Math.PI * 2)
    m.fill()
  }
  ctx.fillStyle = ctx.createPattern(mesh, 'repeat')!
  ctx.fillRect(0, 0, w, h)
}

/** Folds, light and hem stitching over the lettering, so it looks printed on. */
function drawFolds(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.clip()
  // Soft strokes: only the shadow lands on the card, the stroke itself is drawn
  // far off to the left. (Canvas blur filters don't work in Safari.)
  const off = 4000
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#000'
  ctx.shadowBlur = 72
  ctx.shadowOffsetX = off
  for (const [x1, cx1, cx2, x2, width, shade] of [
    [-0.03, 0.15, 0.23, 0.18, 56, 'rgba(0,0,0,0.34)'],
    [1.03, 0.82, 0.74, 0.8, 56, 'rgba(0,0,0,0.34)'],
    [0.36, 0.3, 0.42, 0.36, 66, 'rgba(255,255,255,0.3)'],
    [0.62, 0.68, 0.58, 0.66, 66, 'rgba(0,0,0,0.2)'],
    [0.08, 0.2, 0.31, 0.27, 34, 'rgba(255,255,255,0.22)'],
  ] as const) {
    ctx.shadowColor = shade
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(x1 * w - off, h * 0.08)
    ctx.bezierCurveTo(cx1 * w - off, h * 0.38, cx2 * w - off, h * 0.7, x2 * w - off, h * 1.06)
    ctx.stroke()
  }
  ctx.restore()
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, 'rgba(0,0,0,0.2)')
  g.addColorStop(0.16, 'rgba(255,255,255,0.1)')
  g.addColorStop(1, 'rgba(0,0,0,0.2)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'
  ctx.lineWidth = 4
  ctx.setLineDash([14, 8])
  ctx.beginPath()
  ctx.moveTo(0, 20)
  ctx.lineTo(w, 20)
  ctx.stroke()
  ctx.restore()
}

export async function renderCard(
  canvas: HTMLCanvasElement,
  data: CardData,
  opts: {
    format: CardFormat
    template: CardTemplate
    photo: ImageBitmap | null
    /** Where the photo sits when it overflows its box: 0 = left/top edge, 1 = right/bottom edge. */
    photoX: number
    photoY: number
    /** 1 = just covers its box; up to 3× closer. */
    zoom: number
    /** Team logos loaded by loadLogos, keyed by URL. */
    logos?: Map<string, ImageBitmap>
  },
) {
  const { w, h } = SIZES[opts.format]
  const panelH = PANEL[opts.format]
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const family = fontFamily()
  /** Display lettering. */
  const D = (px: number) => `900 ${px}px ${family}`
  const S = (px: number, weight = 500) => `${weight} ${px}px ${family}`
  const logos = opts.logos ?? new Map<string, ImageBitmap>()
  // On match and award cards a photo takes the place of the shirt.
  const photoPanel = !!opts.photo && data.kind !== 'player'
  const paper = opts.template === 'paper' && !photoPanel
  const fabric = opts.template === 'kit' && !photoPanel
  const bg = paper ? '#ffffff' : BLACK
  const fg = paper ? BLACK : '#ffffff'
  const muted = paper ? 'rgba(11,11,12,0.68)' : 'rgba(255,255,255,0.72)'
  const text = (
    s: string,
    x: number,
    y: number,
    font: string,
    color: string,
    align: CanvasTextAlign = 'left',
    plate?: string,
    outline = false,
  ) => {
    ctx.font = font
    if (plate && outline) {
      // Big numbers: outlined, so the pattern stays in view (see numberStyle).
      ctx.textAlign = align
      ctx.strokeStyle = plate
      ctx.lineJoin = 'round'
      ctx.lineWidth = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 400) * 0.1
      ctx.strokeText(s, x, y)
    } else if (plate) {
      // A solid panel under lettering that wouldn't read on the kit's pattern.
      ctx.textAlign = align
      const m = ctx.measureText(s)
      const pad = 12 + m.actualBoundingBoxAscent * 0.06
      ctx.fillStyle = plate
      ctx.fillRect(
        x - m.actualBoundingBoxLeft - pad,
        y - m.actualBoundingBoxAscent - pad,
        m.actualBoundingBoxLeft + m.actualBoundingBoxRight + pad * 2,
        m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + pad * 2,
      )
    }
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(s, x, y)
  }
  /** Same, shrunk until it fits `max` pixels wide. */
  const fitted = (
    s: string,
    x: number,
    y: number,
    max: number,
    font: (px: number) => string,
    px: number,
    color: string,
    align: CanvasTextAlign = 'left',
    plate?: string,
  ) => text(s, x, y, font(fitText(ctx, s, max, font, px)), color, align, plate)
  /** An uploaded logo always shows; a plain monogram only where no shirt carries the team's colour. */
  const badgeAt = (x: number, y: number, size: number, b: CardBadge) => {
    if ((b.logo && logos.has(b.logo)) || !fabric) {
      drawBadge(ctx, x, y, size, b, logos, bg, muted, (px) => D(px))
    }
  }

  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  ctx.textBaseline = 'alphabetic'

  const [homeKit, awayKit] =
    data.kind === 'match' ? matchKits(data.home.color, data.away.color) : [panelColor(data), undefined]
  if (photoPanel) {
    drawPhoto(ctx, opts.photo!, photoBox(data.kind, opts.format), opts)
    const g = ctx.createLinearGradient(0, 0, 0, panelH)
    g.addColorStop(0, 'rgba(11,11,12,0.6)')
    g.addColorStop(0.4, 'rgba(11,11,12,0.25)')
    g.addColorStop(1, 'rgba(11,11,12,0.8)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, panelH)
  } else if (fabric) {
    drawFabric(ctx, w, panelH, homeKit, awayKit)
  }
  const print = fabric ? printOn(homeKit) : fg
  const awayPrint = fabric && awayKit ? printOn(awayKit) : fg
  const plate = fabric ? lettering(homeKit).plate : undefined
  const awayPlate = fabric && awayKit ? lettering(awayKit).plate : undefined
  const footerTop = h - PAD - 150

  if (data.kind === 'match') {
    fitted(data.home.name, 100, 130, w * 0.39, (px) => S(px, 800), 52, print, 'left', plate)
    fitted(data.away.name, w - 100, 130, w * 0.39, (px) => S(px, 800), 52, awayPrint, 'right', awayPlate)
    badgeAt(100, 170, 120, data.home)
    badgeAt(w - 220, 170, 120, data.away)
    // Both scores at one size, set by the longer: big enough to fill the shirt.
    const longest = '0'.repeat(Math.max(String(data.home.score).length, String(data.away.score).length))
    const size = fitText(ctx, longest, w * 0.4, (px) => D(px), opts.format === 'story' ? 880 : 640)
    ctx.font = D(size)
    const cap = ctx.measureText('0').actualBoundingBoxAscent
    const baseline = 220 + (panelH - 220 + cap) / 2
    text(String(data.home.score), w * 0.27, baseline, D(size), print, 'center', plate, true)
    text(String(data.away.score), w * 0.73, baseline, D(size), awayPrint, 'center', awayPlate, true)
    if (fabric) drawFolds(ctx, w, panelH)

    let y = panelH + 84
    if (data.pens) {
      text(`Pens ${data.pens}`, w / 2, y, S(40, 700), fg, 'center')
      y += 62
    }
    // Scorers: as many lines as fit above the footer; the rest become "+N more".
    const lineH = 50
    const fit = Math.max(1, Math.floor((footerTop - 40 - y) / lineH) + 1)
    for (const [x, align, list] of [
      [PAD, 'left', data.scorers.home],
      [w - PAD, 'right', data.scorers.away],
    ] as const) {
      scorerLines(list, fit).forEach((line, i) =>
        fitted(line, x, y + i * lineH, w * 0.42, (px) => S(px), 36, muted, align),
      )
    }
    drawFooter(
      [data.competition, data.round].filter(Boolean).join(' · '),
      // The trust level is always on result cards (I6).
      [data.date ? `Full time · ${data.date}` : 'Full time', data.trust].join(' · '),
    )
  } else if (data.kind === 'award') {
    fitted(data.title, 100, 150, w - 200, (px) => S(px, 800), 60, print, 'left', plate)
    if (data.badge) badgeAt(100, 210, 200, data.badge)
    fitted(
      data.headline,
      100,
      panelH - (data.sub ? 170 : 100),
      w - 200,
      (px) => D(px),
      210,
      print,
      'left',
      plate,
    )
    if (data.sub) fitted(data.sub, 100, panelH - 90, w - 200, (px) => S(px, 600), 44, print, 'left', plate)
    if (fabric) drawFolds(ctx, w, panelH)
    drawStats(data.stats, PAD)
    drawFooter(data.tournament, 'Tournament awards')
  } else {
    // The back of the shirt: name across the shoulders, number below.
    const story = opts.format === 'story'
    ctx.letterSpacing = '10px'
    // Without a photo card over the hem, the lettering sits lower to fill the shirt.
    const nameY = story ? (opts.photo ? 290 : 380) : 200
    fitted(shirtName(data.name), w / 2, nameY, w - 260, (px) => S(px, 800), 150, print, 'center', plate)
    ctx.letterSpacing = '0px'
    if (data.number != null) {
      const size = fitText(ctx, String(data.number), w * 0.74, (px) => D(px), story ? 860 : 600)
      ctx.font = D(size)
      const top = nameY + (story ? (opts.photo ? 90 : 120) : 50)
      const baseline = top + ctx.measureText('0').actualBoundingBoxAscent
      text(String(data.number), w / 2, baseline, D(size), print, 'center', plate, true)
    }
    if (data.badge?.logo) badgeAt(100, 60, 110, data.badge)
    if (fabric) drawFolds(ctx, w, panelH)
    let x = PAD
    if (opts.photo) {
      const box = photoBox('player', opts.format)
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.45)'
      ctx.shadowBlur = 40
      ctx.shadowOffsetY = 14
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(box.x - 12, box.y - 12, box.w + 24, box.h + 24)
      ctx.restore()
      drawPhoto(ctx, opts.photo, box, opts)
      x = box.x + box.w + 70
    }
    drawStats(data.stats, x)
    drawFooter([data.name, data.team].filter(Boolean).join(', '), data.filterLabel)
  }

  // QR to the page (scan from a story to open the match/profile).
  const qr = document.createElement('canvas')
  await QRCode.toCanvas(qr, data.url, { margin: 1, width: 170, color: { dark: BLACK, light: '#ffffff' } })
  ctx.drawImage(qr, w - PAD - 170, h - PAD - 170)

  function drawStats(stats: { label: string; value: number | string }[], x: number) {
    if (!stats.length) return
    const cw = (w - PAD - x) / stats.length
    stats.forEach((s, i) => {
      fitted(String(s.value), x + i * cw, panelH + 180, cw - 24, (px) => D(px), 170, fg)
      fitted(s.label, x + i * cw, panelH + 234, cw - 24, (px) => S(px), 38, muted)
    })
  }

  function drawFooter(line: string, detail: string) {
    const max = w - PAD * 2 - 170 - 40 // clear of the QR code
    fitted(line, PAD, h - PAD - 122, max, (px) => S(px, 700), 38, fg)
    fitted(detail, PAD, h - PAD - 70, max, (px) => S(px), 34, muted)
    text('The Scout', PAD, h - PAD, D(50), fg)
  }
}

/** Kit for a player or award card; black when no team is involved. */
function panelColor(data: PlayerCardData | AwardCardData): Paint {
  return data.kind === 'player' ? data.color : (data.badge?.color ?? BLACK)
}
