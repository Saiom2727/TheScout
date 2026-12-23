/** Canvas helpers shared by the share cards (render.ts) and the match day posters (poster.ts). */
import QRCode from 'qrcode'
import { isTileLogo } from '@/lib/avatar'

export type CardFormat = 'story' | 'feed'

/** A team badge: the uploaded logo when there is one, else a coloured monogram. */
export type CardBadge = { short: string; color: string; logo: string | null }

export const SIZES: Record<CardFormat, { w: number; h: number }> = {
  story: { w: 1080, h: 1920 },
  feed: { w: 1080, h: 1350 },
}

export function fontFamilies() {
  const css = getComputedStyle(document.documentElement)
  const display = css.getPropertyValue('--font-barlow').trim() || 'sans-serif'
  const sans = css.getPropertyValue('--font-geist-sans').trim() || 'sans-serif'
  return { display, sans }
}

/**
 * A team badge in a size×size box at (x, y), like the TeamBadge component: a
 * flat logo tile edge to edge, an older transparent logo on a white tile (kept
 * whole), or the coloured monogram.
 */
export function drawBadge(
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
  const radius = size * 0.2
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, size, size, radius)
  ctx.fillStyle = logo ? '#ffffff' : badge.color
  ctx.fill()
  if (tile) {
    ctx.save()
    ctx.clip()
    ctx.drawImage(logo, x, y, size, size)
    ctx.restore()
  }
  // A tile in (nearly) the background colour would vanish: outline it. (A logo
  // tile's colour isn't known here, so it always gets the outline.)
  if (tile || Math.abs(luminance(logo ? '#ffffff' : badge.color) - luminance(bg)) < 0.15) {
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
    ctx.fillStyle = luminance(badge.color) > 0.4 ? '#0c0d10' : '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    fitText(ctx, text, size * 0.85, font, size * 0.44)
    ctx.fillText(text, x + size / 2, y + size / 2 + size * 0.03)
  }
  ctx.restore()
}

export function fitText(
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

export function luminance(hex: string) {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** QR to the page (scan from a story to open the match, tournament or profile). */
export async function drawQr(ctx: CanvasRenderingContext2D, url: string, x: number, y: number) {
  const qr = document.createElement('canvas')
  await QRCode.toCanvas(qr, url, { margin: 1, width: 170, color: { dark: '#0c0d10', light: '#ffffff' } })
  ctx.drawImage(qr, x, y)
}
