/**
 * Match posters and tournament match day cards: what to share before kick-off.
 * Always light lettering on a dark background. Drawn on the share-card canvas
 * (see render.ts, which also exports the PNG).
 */
import { isTileLogo } from '@/lib/avatar'
import {
  drawBadge,
  drawQr,
  fitText,
  fontFamilies,
  luminance,
  SIZES,
  type CardBadge,
  type CardFormat,
} from './canvas'
import type { RenderOptions } from './render'
import { awayColor } from './shirt-colors'
import { drawStadium } from './stadium'

/** Poster for a match that hasn't been played yet. */
export type PosterCardData = {
  kind: 'poster'
  competition: string
  round: string | null
  /** Already formatted in the match's timezone; null when not decided. */
  day: string | null
  time: string | null
  venue: string | null
  home: CardBadge & { name: string }
  away: CardBadge & { name: string }
  url: string
}

/** A tournament's fixtures for one day. */
export type ScheduleCardData = {
  kind: 'schedule'
  tournament: string
  /** The tournament's colour, for the Colours background. */
  color: string
  /** Already formatted; null when the matches have no date yet. */
  day: string | null
  /** The ground, when every match is at the same one. */
  venue: string | null
  matches: ScheduleMatch[]
  url: string
}
export type ScheduleMatch = {
  /** Already formatted; null when not decided. */
  time: string | null
  round: string | null
  /** Only when the day is spread over several grounds. */
  venue: string | null
  home: CardBadge & { name: string }
  away: CardBadge & { name: string }
}

const INK = '#0c0d10'
const VOLT = '#d4ff3a'
const MUTED = 'rgba(255,255,255,0.8)'
const PAD = 72

// Shirt outline on a 400×440 box.
const BODY =
  'M158 40C170 62 230 62 242 40L300 60C312 100 296 130 293 160C290 240 294 330 298 410C240 424 160 424 102 410C106 330 110 240 107 160C104 130 88 100 100 60Z'
const SLEEVE =
  'M102 59C70 72 50 110 22 174C38 190 62 201 84 204C92 186 102 170 108 158C104 130 92 100 102 59Z'
const CUFF = 'M22 174C38 190 62 201 84 204L89 193C68 189 44 178 28 162Z'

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

/** A team shirt with its logo, or its short name, on the chest. */
function drawShirt(
  ctx: CanvasRenderingContext2D,
  cx: number,
  top: number,
  width: number,
  color: string,
  team: CardBadge,
  logo: ImageBitmap | undefined,
  font: (px: number) => string,
) {
  const shirt = document.createElement('canvas')
  const s = width / 400
  shirt.width = Math.ceil(width)
  shirt.height = Math.ceil(440 * s)
  const c = shirt.getContext('2d')!
  c.scale(s, s)
  const body = new Path2D(BODY)
  const sleeve = new Path2D(SLEEVE)
  const cuff = new Path2D(CUFF)
  // Collar and cuffs: the shirt colour, darker (lighter on a near-black shirt).
  const trim = luminance(color) < 0.03 ? 'rgba(255,255,255,0.24)' : 'rgba(0,0,0,0.45)'
  for (const right of [false, true]) {
    c.save()
    if (right) {
      c.translate(400, 0)
      c.scale(-1, 1)
    }
    c.fillStyle = color
    c.fill(sleeve)
    c.fillStyle = trim
    c.fill(cuff)
    c.restore()
  }
  c.fillStyle = color
  c.fill(body)
  c.strokeStyle = trim
  c.lineWidth = 11
  c.stroke(new Path2D('M158 40C170 54 230 54 242 40'))
  if (logo) {
    const scale = Math.min(140 / logo.width, 140 / logo.height)
    const lw = logo.width * scale
    const lh = logo.height * scale
    if (!isTileLogo(team.logo)) {
      // Older logos are transparent: keep them readable on any kit.
      c.fillStyle = '#ffffff'
      c.beginPath()
      c.roundRect(122, 122, 156, 156, 28)
      c.fill()
    }
    c.save()
    c.beginPath()
    c.roundRect(200 - lw / 2, 200 - lh / 2, lw, lh, isTileLogo(team.logo) ? 28 : 0)
    c.clip()
    c.drawImage(logo, 200 - lw / 2, 200 - lh / 2, lw, lh)
    c.restore()
  } else {
    const label = team.short.slice(0, 4).toUpperCase()
    c.textAlign = 'center'
    const px = fitText(c, label, 160, font, 92)
    const cap = px * 0.73
    c.fillStyle = luminance(color) > 0.4 ? INK : '#ffffff'
    c.fillText(label, 200, 200 + cap / 2)
  }
  // Light and folds, only where there is cloth.
  c.globalCompositeOperation = 'source-atop'
  const across = c.createLinearGradient(0, 0, 400, 0)
  for (const [at, shade] of [
    [0.04, 'rgba(0,0,0,0.36)'],
    [0.3, 'rgba(0,0,0,0.04)'],
    [0.42, 'rgba(255,255,255,0.16)'],
    [0.62, 'rgba(0,0,0,0.06)'],
    [0.96, 'rgba(0,0,0,0.45)'],
  ] as const)
    across.addColorStop(at, shade)
  c.fillStyle = across
  c.fillRect(0, 0, 400, 440)
  const down = c.createLinearGradient(0, 0, 0, 440)
  down.addColorStop(0, 'rgba(255,255,255,0.14)')
  down.addColorStop(0.45, 'rgba(0,0,0,0)')
  down.addColorStop(1, 'rgba(0,0,0,0.42)')
  c.fillStyle = down
  c.fillRect(0, 0, 400, 440)
  // Soft strokes made of shadow only, since canvas blur filters don't work in Safari. Shadow offsets ignore the scale.
  c.lineCap = 'round'
  c.strokeStyle = '#000'
  c.shadowBlur = 16 * s
  c.shadowOffsetX = 2000 * s
  c.translate(-2000, 0)
  for (const [d, shade, lw] of [
    ['M112 168C140 196 150 250 132 330M288 168C262 200 252 246 272 336', 'rgba(0,0,0,0.4)', 11],
    ['M104 62C120 92 114 130 109 160M296 62C280 92 286 130 291 160', 'rgba(0,0,0,0.4)', 9],
    ['M130 176C158 210 162 262 148 330M270 180C246 214 240 262 254 320', 'rgba(255,255,255,0.3)', 8],
    ['M150 396C190 380 230 392 262 372', 'rgba(0,0,0,0.3)', 9],
  ] as const) {
    c.shadowColor = shade
    c.lineWidth = lw
    c.stroke(new Path2D(d))
  }
  ctx.save()
  // A little floodlight behind, so a black shirt still stands out on a dark poster.
  ctx.shadowColor = 'rgba(255,255,255,0.5)'
  ctx.shadowBlur = 46
  ctx.drawImage(shirt, cx - width / 2, top)
  ctx.restore()
}

/** A long name split at the space nearest its middle, so it stays large enough to read. */
function twoLines(name: string): [string, string?] {
  const spaces = [...name.matchAll(/ /g)].map((m) => m.index)
  if (name.length <= 16 || !spaces.length) return [name]
  const mid = name.length / 2
  const at = spaces.reduce((best, i) => (Math.abs(i - mid) < Math.abs(best - mid) ? i : best))
  return [name.slice(0, at), name.slice(at + 1)]
}

/** Fitted, single-line lettering for posters and match day cards. */
function lineOn(ctx: CanvasRenderingContext2D) {
  return (
    s: string,
    x: number,
    y: number,
    max: number,
    font: (px: number) => string,
    px: number,
    color = '#ffffff',
    align: CanvasTextAlign = 'center',
  ) => {
    fitText(ctx, s, max, font, px)
    // Too long even at the smallest size: cut it, rather than run off the poster.
    let shown = s
    while (shown.length > 1 && ctx.measureText(shown).width > max) shown = `${shown.slice(0, -2).trimEnd()}…`
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(shown, x, y)
  }
}

/**
 * MATCH DAY across the card, on one or two lines, with the top of the letters at
 * `top`. Returns the last baseline.
 */
function drawTitle(
  ctx: CanvasRenderingContext2D,
  top: number,
  w: number,
  font: (px: number) => string,
  twoRows: boolean,
) {
  ctx.textAlign = 'left'
  const widest = twoRows ? 'MATCH' : 'MATCH DAY'
  const px = fitText(ctx, widest, w - PAD * 2, font, 360)
  const cap = ctx.measureText('H').actualBoundingBoxAscent
  let base = top + cap
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = 24
  ctx.shadowOffsetY = 6
  ctx.fillStyle = '#ffffff'
  const both = ctx.measureText(widest).width
  const left = (w - both) / 2
  ctx.fillText('MATCH', left, base)
  ctx.fillStyle = VOLT
  if (twoRows) {
    base += cap + px * 0.1
    ctx.fillText('DAY', (w - ctx.measureText('DAY').width) / 2, base)
  } else {
    ctx.fillText('DAY', left + both - ctx.measureText('DAY').width, base)
  }
  ctx.restore()
  return base
}

/** Full-size background: photo, team colours, stadium or black, dark enough for white lettering. */
function drawPosterBackdrop(
  ctx: CanvasRenderingContext2D,
  opts: RenderOptions,
  color: string,
  away?: string,
) {
  const { w, h } = SIZES[opts.format]
  const scrim = (stops: [number, number][]) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    for (const [at, a] of stops) g.addColorStop(at, `rgba(8,9,12,${a})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, w, h)
  ctx.textBaseline = 'alphabetic'
  if (opts.photo) {
    drawPhoto(ctx, opts.photo, { x: 0, y: 0, w, h }, opts)
    scrim([
      [0, 0.72],
      [0.35, 0.4],
      [0.6, 0.55],
      [0.8, 0.9],
      [1, 0.96],
    ])
  } else if (opts.template === 'colours') {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, w, h)
    if (away) {
      ctx.fillStyle = away
      ctx.fillRect(w / 2, 0, w / 2, h)
    }
    scrim([
      [0, 0.6],
      [0.45, 0.45],
      [0.75, 0.82],
      [1, 0.94],
    ])
  } else if (opts.template === 'stadium') {
    drawStadium(ctx, w, h)
  }
}

/** Match poster: MATCH DAY, the two shirts, then when and where. Always light on dark. */
export async function drawPoster(ctx: CanvasRenderingContext2D, data: PosterCardData, opts: RenderOptions) {
  const { w, h } = SIZES[opts.format]
  const story = opts.format === 'story'
  const { display, sans } = fontFamilies()
  const D = (px: number) => `italic 800 ${px}px ${display}`
  const N = (px: number) => `800 ${px}px ${display}` // team names
  const B = (px: number) => `600 ${px}px ${sans}`
  const homeColor = data.home.color
  const away = awayColor(homeColor, data.away.color)
  const line = lineOn(ctx)
  drawPosterBackdrop(ctx, opts, homeColor, away)

  // The story has room for MATCH and DAY on two lines; the feed card has them on one.
  const y = story
    ? { kicker: 200, title: 250, art: 850, artW: 460, names: 1450, rule: 1500, when: 1600, venue: 1665 }
    : { kicker: 100, title: 134, art: 380, artW: 450, names: 965, rule: 1003, when: 1090, venue: 1146 }

  ctx.letterSpacing = '6px'
  line(
    [data.competition, data.round].filter(Boolean).join(' · ').toUpperCase(),
    w / 2,
    y.kicker,
    w - PAD * 2,
    B,
    36,
  )
  ctx.letterSpacing = '0px'

  drawTitle(ctx, y.title, w, D, story)

  const logos = opts.logos ?? new Map<string, ImageBitmap>()
  const sides = [
    [data.home, homeColor, w * 0.26],
    [data.away, away, w * 0.74],
  ] as const
  for (const [team, color, x] of sides) {
    const logo = team.logo ? logos.get(team.logo) : undefined
    drawShirt(ctx, x, y.art, y.artW, color, team, logo, D)
    const [first, second] = twoLines(team.name.toUpperCase())
    if (second) line(first, x, y.names - 44, w * 0.41, N, 48)
    line(second ?? first, x, y.names, w * 0.41, N, second ? 48 : 62)
  }
  line('VS', w / 2, y.art + y.artW * 0.6, 120, D, 84, VOLT)

  ctx.fillStyle = VOLT
  ctx.fillRect(PAD, y.rule, w - PAD * 2, 5)
  line(
    [data.day, data.time].filter(Boolean).join(' · ') || 'Date to be confirmed',
    w / 2,
    y.when,
    w - PAD * 2,
    D,
    68,
  )
  if (data.venue) line(data.venue, w / 2, y.venue, w - PAD * 2, B, 38, MUTED)

  const qrY = h - 170 - (story ? PAD : 24)
  line('THE SCOUT', PAD, qrY + 158, 500, D, 54, VOLT, 'left')
  await drawQr(ctx, data.url, w - PAD - 170, qrY)
}

/** Most matches that stay readable on one match day card; the studio splits longer days. */
export const SCHEDULE_ROWS: Record<CardFormat, number> = { story: 8, feed: 6 }

/** Match day card: MATCH DAY and the date, then one row per match: home, kick-off, away. */
export async function drawSchedule(
  ctx: CanvasRenderingContext2D,
  data: ScheduleCardData,
  opts: RenderOptions,
) {
  const { w, h } = SIZES[opts.format]
  const story = opts.format === 'story'
  const { display, sans } = fontFamilies()
  const D = (px: number) => `italic 800 ${px}px ${display}`
  const N = (px: number) => `800 ${px}px ${display}` // team names
  const B = (px: number) => `600 ${px}px ${sans}`
  const line = lineOn(ctx)
  const logos = opts.logos ?? new Map<string, ImageBitmap>()
  drawPosterBackdrop(ctx, opts, data.color)

  const y = story
    ? { kicker: 200, title: 250, day: 100, venue: 58, gap: 44 }
    : { kicker: 96, title: 124, day: 82, venue: 50, gap: 30 }
  ctx.letterSpacing = '6px'
  line(data.tournament.toUpperCase(), w / 2, y.kicker, w - PAD * 2, B, 36)
  ctx.letterSpacing = '0px'

  let at = drawTitle(ctx, y.title, w, D, false)
  at += y.day
  line(data.day ?? 'Dates to be confirmed', w / 2, at, w - PAD * 2, D, 64)
  if (data.venue) {
    at += y.venue
    line(data.venue, w / 2, at, w - PAD * 2, B, 36, MUTED)
  }

  // The rows share the space down to the QR code; a short day gets bigger rows, centred.
  const qrY = h - 170 - (story ? PAD : 24)
  const top = at + y.gap
  const bottom = qrY - (story ? 48 : 24)
  const rowH = Math.min(story ? 290 : 220, (bottom - top) / data.matches.length)
  const first = top + (bottom - top - rowH * data.matches.length) / 2
  // Rows sit on a dark panel, so names read over the crowd, a photo or a bright kit.
  ctx.fillStyle = 'rgba(8,9,12,0.66)'
  ctx.fillRect(PAD / 2, first, w - PAD, rowH * data.matches.length)
  ctx.fillStyle = VOLT
  ctx.fillRect(PAD / 2, first, w - PAD, 5)

  // With several grounds, each row has a strip at the bottom for its round and ground.
  const strip = data.matches.some((m) => m.venue) ? 36 : 0
  const room = rowH - strip
  const badge = Math.min(96, room * 0.64)
  const clock = 216 // width of the kick-off column
  const nameW = w / 2 - PAD - clock / 2 - badge - 20
  const namePx = Math.min(54, room * 0.34)
  data.matches.forEach((m, i) => {
    const rowTop = first + i * rowH
    const mid = rowTop + room / 2 + (strip ? 4 : 0)
    if (i) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      ctx.fillRect(PAD, rowTop, w - PAD * 2, 2)
    }
    // Centre column: the time, with the round under it (or in the strip).
    const under = strip ? null : m.round
    const timePx = Math.min(76, room * 0.46)
    const timeY = mid + timePx * (under ? 0.12 : 0.36)
    line(m.time ?? 'TBC', w / 2, timeY, clock - 12, D, timePx, VOLT)
    if (under) line(under, w / 2, timeY + 36, clock - 12, B, 26, MUTED)
    if (strip) {
      const where = [m.round, m.venue].filter(Boolean).join(' · ')
      line(where, w / 2, rowTop + rowH - 18, w - PAD * 2, B, 26, MUTED)
    }
    for (const right of [false, true]) {
      const team = right ? m.away : m.home
      const edge = right ? w - PAD : PAD
      drawBadge(ctx, right ? edge - badge : edge, mid - badge / 2, badge, team, logos, INK, MUTED, D)
      const x = right ? edge - badge - 20 : edge + badge + 20
      // Both lines of a long name at one size, set by the longer.
      const lines = twoLines(team.name.toUpperCase()).filter((l) => l !== undefined)
      const size = Math.min(...lines.map((l) => fitText(ctx, l, nameW, N, namePx)))
      lines.forEach((l, n) => {
        const nameY = mid + size * (0.36 + (n - (lines.length - 1) / 2) * 1.1)
        line(l, x, nameY, nameW, N, size, '#ffffff', right ? 'right' : 'left')
      })
    }
  })

  line('THE SCOUT', PAD, qrY + 158, 500, D, 54, VOLT, 'left')
  await drawQr(ctx, data.url, w - PAD - 170, qrY)
}
