/**
 * Backdrop for match posters: a floodlit ground at night, drawn in code so no
 * stock photo is needed. The crowd is random but seeded, so the poster looks
 * the same every time it is redrawn.
 */

function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function drawStadium(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rnd = seeded(11)
  const horizon = h * 0.56
  const roof = h * 0.27
  const fade = (y0: number, y1: number, stops: [number, string][]) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1)
    for (const [at, color] of stops) g.addColorStop(at, color)
    return g
  }
  const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(${color},${alpha})`)
    g.addColorStop(0.25, `rgba(${color},${alpha * 0.4})`)
    g.addColorStop(1, `rgba(${color},0)`)
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  /** The bowl dips in the middle: how far down a tier edge is at x. */
  const dip = (x: number, depth: number) => depth * (1 - ((x - w / 2) / (w / 2)) ** 2)

  // Sky
  ctx.fillStyle = fade(0, horizon, [
    [0, '#05080f'],
    [0.6, '#14263f'],
    [1, '#2b4a6b'],
  ])
  ctx.fillRect(0, 0, w, horizon)

  // Stands
  const roofAt = (x: number) => roof + dip(x, h * 0.085)
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(0, roofAt(0))
  for (let x = 0; x <= w; x += 20) ctx.lineTo(x, roofAt(x))
  ctx.lineTo(w, horizon)
  ctx.lineTo(0, horizon)
  ctx.closePath()
  ctx.fillStyle = fade(roof, horizon, [
    [0, '#07090d'],
    [0.35, '#10151d'],
    [1, '#1c2530'],
  ])
  ctx.fill()
  ctx.clip()
  // Crowd: rows of small, mostly dim dots that follow the bowl.
  const shades = ['255,255,255', '190,205,225', '120,140,170', '225,190,160']
  for (let row = 0; row < 62; row++) {
    const t = row / 62
    if (t > 0.42 && t < 0.5) continue // walkway between the tiers
    for (let x = rnd() * 9; x < w; x += 7 + rnd() * 6) {
      const top = roofAt(x) + h * 0.045
      const y = top + (horizon - 26 - top) * t + rnd() * 3
      ctx.fillStyle = `rgba(${shades[Math.floor(rnd() * shades.length)]},${(0.08 + rnd() ** 3 * 0.5).toFixed(2)})`
      ctx.beginPath()
      ctx.arc(x, y, 1.7 + t * 1.6, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  // Pitchside boards
  ctx.fillStyle = '#0a0d12'
  ctx.fillRect(0, horizon - 24, w, 24)
  ctx.fillStyle = 'rgba(255,255,255,0.28)'
  ctx.fillRect(0, horizon - 24, w, 2)
  ctx.restore()

  // Pitch, with mown stripes running to a vanishing point.
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, horizon, w, h - horizon)
  ctx.clip()
  ctx.fillStyle = fade(horizon, h, [
    [0, '#3f7d3a'],
    [0.3, '#2a5f2b'],
    [1, '#0d2611'],
  ])
  ctx.fillRect(0, horizon, w, h - horizon)
  const vanish = horizon - h * 0.16
  /** Pitch position (−1…1 across, 0…1 towards the viewer) to the canvas. */
  const at = (u: number, v: number): [number, number] => {
    const y = horizon + 12 + (h - horizon) * v ** 1.7
    return [w / 2 + u * w * 0.44 * ((y - vanish) / (horizon - vanish)), y]
  }
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  for (let i = -7; i < 7; i += 2) {
    ctx.beginPath()
    ctx.moveTo(...at(i / 4, 0))
    ctx.lineTo(...at((i + 1) / 4, 0))
    ctx.lineTo(...at((i + 1) / 4, 1))
    ctx.lineTo(...at(i / 4, 1))
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'
  ctx.lineWidth = 4
  const path = (points: [number, number][]) => {
    ctx.beginPath()
    points.forEach(([u, v], i) => (i ? ctx.lineTo(...at(u, v)) : ctx.moveTo(...at(u, v))))
    ctx.stroke()
  }
  path([
    [-1, 1],
    [-1, 0],
    [1, 0],
    [1, 1],
  ])
  path([
    [-0.45, 0],
    [-0.45, 0.2],
    [0.45, 0.2],
    [0.45, 0],
  ])
  path([
    [-1, 0.6],
    [1, 0.6],
  ])
  path(
    Array.from({ length: 61 }, (_, i) => {
      const a = (i / 60) * Math.PI * 2
      return [Math.cos(a) * 0.3, 0.6 + Math.sin(a) * 0.14]
    }),
  )
  ctx.restore()

  // Floodlights along the roof, their haze, and light on the grass.
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (const x of [0.06, 0.24, 0.76, 0.94].map((f) => f * w)) {
    const y = roofAt(x) + 4
    glow(x, y, w * 0.42, '150,190,255', 0.32)
    for (let i = -4; i <= 4; i++) glow(x + i * 17, y + Math.abs(i) * 0.4, 26, '255,255,255', 0.95)
  }
  glow(w / 2, horizon, w * 0.75, '150,190,220', 0.24)
  ctx.restore()

  // Darker towards the edges, and at the bottom where the details are printed.
  ctx.fillStyle = fade(0, h, [
    [0, 'rgba(5,7,10,0.55)'],
    [0.25, 'rgba(5,7,10,0.12)'],
    [0.55, 'rgba(5,7,10,0.1)'],
    [0.76, 'rgba(5,7,10,0.74)'],
    [1, 'rgba(5,7,10,0.94)'],
  ])
  ctx.fillRect(0, 0, w, h)
}
