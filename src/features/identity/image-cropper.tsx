'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { Avatar } from '@/ui/misc'
import { TeamBadge } from '@/ui/team-badge'
import { cx } from '@/ui/cx'
import { clampCrop, type Crop, type Fit, INITIAL_CROP, layout, zoomAt, zoomRange } from './crop'
import { analyseLogo, LOGO_FILL, logoBackground, type LogoAnalysis, type LogoBackground } from './logo'

/** The crop frame takes this share of the stage; the rest shows the image dimmed. */
const FRAME = 0.8

/**
 * Draw the cropped image onto a size×size canvas and encode it: a photo as
 * WebP; a logo (when given a `background`) flattened onto it as a lossless PNG.
 */
export async function renderCrop(
  bmp: ImageBitmap,
  fit: Fit,
  crop: Crop,
  size: number,
  background?: string,
  aspect = 1,
): Promise<Blob> {
  const canvas = drawCrop(bmp, fit, crop, frameSize(size, aspect), background, aspect)
  const blob = await new Promise<Blob | null>((res) =>
    background ? canvas.toBlob(res, 'image/png') : canvas.toBlob(res, 'image/webp', 0.85),
  )
  if (!blob) throw new Error('encode failed')
  return blob
}

/** Pixel size of a frame of this aspect whose long edge is `size`. */
export function frameSize(size: number, aspect: number): { width: number; height: number } {
  return aspect >= 1
    ? { width: size, height: Math.max(1, Math.round(size / aspect)) }
    : { width: Math.max(1, Math.round(size * aspect)), height: size }
}

/** The cropped image drawn onto a canvas of `out` pixels (the frame), over `background` if given. */
export function drawCrop(
  bmp: ImageBitmap,
  fit: Fit,
  crop: Crop,
  out: { width: number; height: number },
  background?: string,
  aspect = 1,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = out.width
  canvas.height = out.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.imageSmoothingQuality = 'high'
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, out.width, out.height)
  }
  const r = layout(bmp.width, bmp.height, fit, crop, aspect)
  ctx.drawImage(bmp, r.left * out.width, r.top * out.height, r.width * out.width, r.height * out.height)
  return canvas
}

/**
 * A logo upload with its empty transparent margins cut away, so every crest
 * starts at the same size. Analysed on a copy at most 512px across.
 */
async function prepareLogo(bmp: ImageBitmap): Promise<{ bmp: ImageBitmap; logo: LogoAnalysis }> {
  const scale = Math.min(1, 512 / Math.max(bmp.width, bmp.height))
  const w = Math.max(1, Math.round(bmp.width * scale))
  const h = Math.max(1, Math.round(bmp.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return { bmp, logo: { bounds: null, edgeColor: null, light: false } }
  ctx.drawImage(bmp, 0, 0, w, h)
  const logo = analyseLogo(ctx.getImageData(0, 0, w, h).data, w, h)
  const b = logo.bounds
  if (logo.edgeColor || !b || (b.width === w && b.height === h)) return { bmp, logo }
  // Back to full-size pixels, one (scaled) pixel of slack each side.
  const pad = Math.ceil(1 / scale)
  const x = Math.max(0, Math.floor(b.x / scale) - pad)
  const y = Math.max(0, Math.floor(b.y / scale) - pad)
  const x2 = Math.min(bmp.width, Math.ceil((b.x + b.width) / scale) + pad)
  const y2 = Math.min(bmp.height, Math.ceil((b.y + b.height) / scale) + pad)
  const trimmed = await createImageBitmap(bmp, x, y, x2 - x, y2 - y)
  bmp.close()
  return { bmp: trimmed, logo }
}

/** Object URL of a bitmap (the stage shows the trimmed logo, not the original file). */
async function bitmapUrl(bmp: ImageBitmap): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = bmp.width
  canvas.height = bmp.height
  canvas.getContext('2d')?.drawImage(bmp, 0, 0)
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
  if (!blob) throw new Error('encode failed')
  return URL.createObjectURL(blob)
}

const BACKGROUNDS: { key: LogoBackground; label: string }[] = [
  { key: 'auto', label: 'Auto' },
  { key: 'white', label: 'White' },
  { key: 'black', label: 'Black' },
  { key: 'team', label: 'Team colour' },
]

/**
 * Modal editor for a profile photo or team logo: drag to position, zoom with
 * the slider, wheel or pinch, and see live previews at real sizes. Calls
 * `onConfirm` with the final `size`px square WebP; the parent uploads it.
 */
export function ImageCropper({
  source,
  fit,
  size,
  kind,
  name,
  color,
  aspect = 1,
  initialCrop,
  onCancel,
  onConfirm,
  onError,
}: {
  source: Blob
  fit: Fit
  /** Long edge of the result, in pixels. */
  size: number
  /** photo: profile photo (round frame); logo: team logo; post: a match photo in the feed frame. */
  kind: 'photo' | 'logo' | 'post'
  name: string
  color: string
  /** Frame width ÷ height (match photos: the feed frame). */
  aspect?: number
  /** Where to start (re-adjusting a match photo). */
  initialCrop?: Crop
  onCancel: () => void
  onConfirm: (blob: Blob, crop: Crop) => void
  onError: (text: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [img, setImg] = useState<{ bmp: ImageBitmap; url: string; logo: LogoAnalysis | null } | null>(null)
  const [crop, setCrop] = useState<Crop>(INITIAL_CROP)
  const [startCrop, setStartCrop] = useState<Crop>(INITIAL_CROP)
  const [bgChoice, setBgChoice] = useState<LogoBackground>('auto')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const pointers = useRef(new Map<number, { x: number; y: number }>())

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  // Decode the image (EXIF-rotated, so the <img> and the bitmap agree). A logo
  // is trimmed; a transparent one starts with an even margin round it.
  useEffect(() => {
    let cancelled = false
    let made: { bmp: ImageBitmap; url: string } | null = null
    createImageBitmap(source, { imageOrientation: 'from-image' })
      .then(async (decoded) => {
        const { bmp, logo } = kind === 'logo' ? await prepareLogo(decoded) : { bmp: decoded, logo: null }
        if (cancelled) return bmp.close()
        const url = logo ? await bitmapUrl(bmp) : URL.createObjectURL(source)
        if (cancelled) {
          URL.revokeObjectURL(url)
          return bmp.close()
        }
        made = { bmp, url }
        const first =
          initialCrop ?? (logo && !logo.edgeColor ? { ...INITIAL_CROP, zoom: LOGO_FILL } : INITIAL_CROP)
        setStartCrop(first)
        setCrop(first)
        setImg({ ...made, logo })
      })
      .catch(() => !cancelled && onError('Couldn’t read that image. Try a JPG or PNG.'))
    return () => {
      cancelled = true
      if (made) {
        made.bmp.close()
        URL.revokeObjectURL(made.url)
      }
    }
    // initialCrop only matters when the image first loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, kind, onError])

  const background = img?.logo ? logoBackground(bgChoice, img.logo, color) : undefined

  // Small live preview, rendered with the same code as the upload (debounced).
  useEffect(() => {
    if (!img) return
    let url: string | null = null
    const t = setTimeout(() => {
      renderCrop(img.bmp, fit, crop, 160, background, aspect)
        .then((b) => {
          url = URL.createObjectURL(b)
          setPreviewUrl(url)
        })
        .catch(() => {})
    }, 120)
    return () => {
      clearTimeout(t)
      if (url) setTimeout(() => URL.revokeObjectURL(url!), 1000) // let the next preview load first
    }
  }, [img, fit, crop, background, aspect])

  const w = img?.bmp.width ?? 1
  const h = img?.bmp.height ?? 1
  const range = zoomRange(w, h, fit)
  // The frame's share of the (square) stage on each axis; one frame unit is its height.
  const fw = aspect >= 1 ? FRAME : FRAME * aspect
  const fh = aspect >= 1 ? FRAME / aspect : FRAME

  /** Stage pixel → frame units relative to the frame centre. */
  const toFrame = useCallback(
    (clientX: number, clientY: number) => {
      const r = stage.current!.getBoundingClientRect()
      const f = r.width * fh
      return { x: (clientX - r.left - r.width / 2) / f, y: (clientY - r.top - r.height / 2) / f }
    },
    [fh],
  )

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const el = stage.current
    if (!el || !img) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = toFrame(e.clientX, e.clientY)
      setCrop((c) => zoomAt(w, h, fit, c, c.zoom * Math.exp(-e.deltaY * 0.0015), p.x, p.y, aspect))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [img, w, h, fit, toFrame, aspect])

  function onPointerMove(e: React.PointerEvent) {
    const map = pointers.current
    const prev = map.get(e.pointerId)
    if (!prev) return
    const unit = stage.current!.getBoundingClientRect().width * fh
    if (map.size === 1) {
      const dx = (e.clientX - prev.x) / unit
      const dy = (e.clientY - prev.y) / unit
      setCrop((c) => clampCrop(w, h, fit, { ...c, x: c.x + dx, y: c.y + dy }, aspect))
    } else if (map.size === 2) {
      const other = [...map.entries()].find(([id]) => id !== e.pointerId)![1]
      const before = Math.hypot(prev.x - other.x, prev.y - other.y)
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
      if (before > 0) {
        const mid = toFrame((e.clientX + other.x) / 2, (e.clientY + other.y) / 2)
        setCrop((c) => zoomAt(w, h, fit, c, (c.zoom * after) / before, mid.x, mid.y, aspect))
      }
    }
    map.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.shiftKey ? 0.1 : 0.02
    const move: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const delta = move[e.key]
    if (delta) {
      e.preventDefault()
      const [dx, dy] = delta
      setCrop((c) => clampCrop(w, h, fit, { ...c, x: c.x + dx, y: c.y + dy }, aspect))
    } else if (e.key === '+' || e.key === '=' || e.key === '-') {
      e.preventDefault()
      setCrop((c) => zoomAt(w, h, fit, c, c.zoom * (e.key === '-' ? 1 / 1.1 : 1.1), 0, 0, aspect))
    }
  }

  const r = img ? layout(w, h, fit, crop, aspect) : null
  const pctX = (v: number) => `${((1 - fw) / 2 + v * fw) * 100}%`
  const pctY = (v: number) => `${((1 - fh) / 2 + v * fh) * 100}%`
  // Log-scale slider so zooming feels even across the range.
  const toSlider = (z: number) => Math.log(z / range.min) / Math.log(range.max / range.min)
  const fromSlider = (s: number) => range.min * Math.pow(range.max / range.min, s)

  return (
    <dialog
      ref={dialog}
      aria-labelledby="cropper-title"
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
      className="m-auto w-[min(94vw,30rem)] rounded-3xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/60 backdrop:backdrop-blur-sm"
    >
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div>
          <h2 id="cropper-title" className="font-display text-xl font-extrabold uppercase leading-tight">
            {kind === 'logo' ? 'Adjust logo' : 'Adjust photo'}
          </h2>
          <p className="mt-1 text-sm text-ink/70">
            Drag to move it. Zoom with the slider, scroll wheel or pinch.
            {kind === 'post' && ' The frame is what the feed shows, and what’s posted.'}
          </p>
        </div>

        <div
          ref={stage}
          tabIndex={0}
          role="application"
          aria-label={`${kind === 'logo' ? 'Logo' : 'Photo'} position. Arrow keys move it, plus and minus zoom.`}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          }}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => pointers.current.delete(e.pointerId)}
          onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
          className={cx(
            'relative mx-auto aspect-square w-full max-w-80 cursor-grab touch-none select-none overflow-hidden rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-volt/60 active:cursor-grabbing',
            background
              ? null
              : fit === 'contain'
                ? 'bg-white bg-[repeating-conic-gradient(#0c0d1010_0_25%,transparent_0_50%)] bg-size-[20px_20px]'
                : 'bg-ink',
          )}
          style={background ? { background } : undefined}
        >
          {img && r ? (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL
            <img
              src={img.url}
              alt=""
              draggable={false}
              className="pointer-events-none absolute max-w-none"
              style={{
                left: pctX(r.left),
                top: pctY(r.top),
                width: `${r.width * fw * 100}%`,
                height: `${r.height * fh * 100}%`,
              }}
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center">
              <Loader2 className="size-6 animate-spin text-ink/40" aria-hidden />
            </span>
          )}
          {/* Crop frame: everything outside it is dimmed. */}
          <span
            aria-hidden
            className={cx(
              'pointer-events-none absolute shadow-[0_0_0_999px_rgb(12_13_16/0.55)] ring-2 ring-white',
              kind === 'photo' ? 'rounded-full' : kind === 'post' ? 'rounded-xl' : 'rounded-[25%]',
            )}
            style={{
              left: `${((1 - fw) / 2) * 100}%`,
              right: `${((1 - fw) / 2) * 100}%`,
              top: `${((1 - fh) / 2) * 100}%`,
              bottom: `${((1 - fh) / 2) * 100}%`,
            }}
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Zoom out"
            disabled={!img}
            onClick={() => setCrop((c) => zoomAt(w, h, fit, c, c.zoom / 1.2, 0, 0, aspect))}
            className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-ink/5"
          >
            <ZoomOut className="size-5" aria-hidden />
          </button>
          <input
            type="range"
            aria-label="Zoom"
            min={0}
            max={1}
            step={0.001}
            disabled={!img}
            value={toSlider(crop.zoom)}
            onChange={(e) => {
              // Read the value now: React clears currentTarget before the updater runs.
              const zoom = fromSlider(Number(e.currentTarget.value))
              setCrop((c) => zoomAt(w, h, fit, c, zoom, 0, 0, aspect))
            }}
            className="h-2 w-full cursor-pointer accent-ink"
          />
          <button
            type="button"
            aria-label="Zoom in"
            disabled={!img}
            onClick={() => setCrop((c) => zoomAt(w, h, fit, c, c.zoom * 1.2, 0, 0, aspect))}
            className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-ink/5"
          >
            <ZoomIn className="size-5" aria-hidden />
          </button>
        </div>

        {img?.logo && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/60">
              Background
            </legend>
            <div className="flex flex-wrap gap-2">
              {BACKGROUNDS.map((b) => {
                const swatch = logoBackground(b.key, img.logo!, color)
                return (
                  <label
                    key={b.key}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-sm font-semibold ring-1 ring-ink/15 has-checked:bg-ink has-checked:text-white has-checked:ring-ink has-focus-visible:ring-4 has-focus-visible:ring-volt/60"
                  >
                    <input
                      type="radio"
                      name="logo-background"
                      value={b.key}
                      checked={bgChoice === b.key}
                      onChange={() => setBgChoice(b.key)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden
                      className="size-5 rounded-full ring-1 ring-ink/20"
                      style={{ background: swatch }}
                    />
                    {b.label}
                  </label>
                )
              })}
            </div>
          </fieldset>
        )}

        {/* A match photo's stage frame is already its preview. */}
        {kind !== 'post' && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink/5 p-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink/60">Preview</span>
            <div className="flex items-end gap-3">
              {kind === 'logo' ? (
                <>
                  <TeamBadge name={name} logoUrl={previewUrl} color={color} size="lg" tile />
                  <TeamBadge name={name} logoUrl={previewUrl} color={color} size="md" tile />
                  <TeamBadge name={name} logoUrl={previewUrl} color={color} size="sm" tile />
                </>
              ) : (
                <>
                  <Avatar name={name} src={previewUrl} color={color} size="lg" />
                  <Avatar name={name} src={previewUrl} color={color} size="md" />
                  <Avatar name={name} src={previewUrl} color={color} size="sm" />
                </>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={!img}
            onClick={() => setCrop(startCrop)}
            className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-ink/75 hover:bg-ink/5"
          >
            <RotateCcw className="size-4" aria-hidden /> Reset
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-11 rounded-full px-5 text-sm font-bold text-ink/75 hover:bg-ink/5"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!img || saving}
              onClick={async () => {
                if (!img) return
                setSaving(true)
                try {
                  onConfirm(await renderCrop(img.bmp, fit, crop, size, background, aspect), crop)
                } catch {
                  onError('Couldn’t process that image. Try a JPG or PNG.')
                } finally {
                  setSaving(false)
                }
              }}
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-ink px-5 text-sm font-bold text-white hover:bg-ink-2 disabled:opacity-50"
            >
              {saving && <Loader2 className="size-4 animate-spin" aria-hidden />} Save
            </button>
          </div>
        </div>
      </div>
    </dialog>
  )
}
