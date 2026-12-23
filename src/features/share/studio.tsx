'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, ImagePlus, Share2, Trash2 } from 'lucide-react'
import { cx } from '@/ui/cx'
import {
  cardLogos,
  ensureFonts,
  loadLogos,
  loadPhoto,
  renderCard,
  photoBox,
  SCHEDULE_ROWS,
  SIZES,
  type CardData,
  type CardFormat,
  type CardTemplate,
} from './render'
import { splitEvenly } from './schedule'

const TEMPLATES: [CardTemplate, string][] = [
  ['kit', 'Shirt'],
  ['ink', 'Black'],
  ['paper', 'White'],
]
const POSTER_TEMPLATES: [CardTemplate, string][] = [
  ['stadium', 'Stadium'],
  ['kit', 'Shirts'],
  ['ink', 'Black'],
]
const SCHEDULE_TEMPLATES: [CardTemplate, string][] = [
  ['stadium', 'Stadium'],
  ['kit', 'Colours'],
  ['ink', 'Black'],
]
const NOUNS: Partial<Record<CardData['kind'], string>> = {
  poster: 'Match poster',
  schedule: 'Match day card',
}

/**
 * Share Card Studio. The PNG is rendered ahead of time whenever an option
 * changes, so the Share button can call navigator.share immediately inside
 * the tap (iOS drops "user activation" during slow work, W2).
 */
export function ShareStudio({ data: whole, fileName }: { data: CardData; fileName: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [format, setFormat] = useState<CardFormat>('story')
  const [template, setTemplate] = useState<CardTemplate>(
    whole.kind === 'poster' || whole.kind === 'schedule' ? 'stadium' : 'kit',
  )
  // A day with more matches than fit on one card is split; which part is showing, per file name
  // (so another day starts again at its first card).
  const [picked, setPicked] = useState({ fileName, part: 0 })
  const parts = useMemo<CardData[]>(
    () =>
      whole.kind === 'schedule'
        ? splitEvenly(whole.matches, SCHEDULE_ROWS[format]).map((matches) => ({ ...whole, matches }))
        : [whole],
    [whole, format],
  )
  const part = picked.fileName === fileName ? Math.min(picked.part, parts.length - 1) : 0
  const data = parts[part]!
  const [photo, setPhoto] = useState<ImageBitmap | null>(null)
  const [photoX, setPhotoX] = useState(0.5)
  const [photoY, setPhotoY] = useState(0.5)
  const [zoom, setZoom] = useState(1)
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  // Team logos, loaded once per card; null until they're in (or failed).
  const [logos, setLogos] = useState<Map<string, ImageBitmap> | null>(null)
  const logoKey = cardLogos(whole).join('|')
  useEffect(() => {
    let cancelled = false
    let loaded: Map<string, ImageBitmap> | null = null
    void loadLogos(logoKey ? logoKey.split('|') : []).then((m) => {
      loaded = m
      if (cancelled) m.forEach((b) => b.close())
      else setLogos(m)
    })
    return () => {
      cancelled = true
      loaded?.forEach((b) => b.close())
    }
  }, [logoKey])

  useEffect(() => {
    let cancelled = false
    // Wait for the logos so the first PNG (the one Share sends) has them.
    if (!logos) return
    void (async () => {
      await ensureFonts()
      if (cancelled || !canvasRef.current) return
      await renderCard(canvasRef.current, data, { format, template, photo, photoX, photoY, zoom, logos })
      canvasRef.current.toBlob((b) => !cancelled && setBlob(b), 'image/png')
    })()
    return () => {
      cancelled = true
    }
  }, [data, format, template, photo, photoX, photoY, zoom, logos])

  function resetPhoto(next: ImageBitmap | null) {
    photo?.close()
    setPhoto(next)
    setPhotoX(0.5)
    setPhotoY(0.5)
    setZoom(1)
  }

  // Drag the photo on the preview. Moving the pointer right shows more of the photo's left side.
  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!photo) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, px: photoX, py: photoY }
  }
  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current
    if (!d || !photo) return
    const rect = e.currentTarget.getBoundingClientRect()
    const { w, h } = photoBox(data.kind, format)
    const scale = Math.max(w / photo.width, h / photo.height) * zoom
    const overflowX = photo.width * scale - w // card pixels the photo is wider than its box
    const overflowY = photo.height * scale - h
    const toCard = SIZES[format].w / rect.width
    const clamp = (v: number) => Math.min(1, Math.max(0, v))
    if (overflowX > 1) setPhotoX(clamp(d.px - ((e.clientX - d.x) * toCard) / overflowX))
    if (overflowY > 1) setPhotoY(clamp(d.py - ((e.clientY - d.y) * toCard) / overflowY))
  }
  function onPointerUp() {
    drag.current = null
  }

  const file = () =>
    blob
      ? new File([blob], `${fileName}${parts.length > 1 ? `-${part + 1}` : ''}-${format}.png`, {
          type: 'image/png',
        })
      : null

  async function share() {
    const f = file()
    if (!f) return
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f], title: 'The Scout' })
        setStatus('Shared')
      } catch {
        /* user cancelled */
      }
    } else {
      download()
      setStatus('Sharing isn’t supported here, so the image was downloaded instead.')
    }
  }

  function download() {
    const f = file()
    if (!f) return
    const url = URL.createObjectURL(f)
    const a = document.createElement('a')
    a.href = url
    a.download = f.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const templates =
    data.kind === 'poster' ? POSTER_TEMPLATES : data.kind === 'schedule' ? SCHEDULE_TEMPLATES : TEMPLATES
  const noun = NOUNS[data.kind] ?? 'Share card'
  // On posters, match day, match and award cards the photo is the background; on a player card it sits on the shirt.
  const photoFills = !!photo && data.kind !== 'player'
  const { w, h } = SIZES[format]
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex justify-center rounded-3xl bg-ink/5 p-4">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={photo ? `${noun} preview. Drag to move the photo.` : `${noun} preview`}
          className={cx(
            'h-auto max-h-[55vh] w-auto max-w-full rounded-xl shadow-xl sm:max-h-[70vh]',
            // Only block touch scrolling when there's a photo to drag; otherwise the
            // preview fills most of a phone screen and the page can't be scrolled.
            photo && 'cursor-grab touch-none active:cursor-grabbing',
          )}
          style={{ aspectRatio: `${w} / ${h}` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      </div>
      <div className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-ink/65">Format</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['story', 'feed'] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={format === f}
                onClick={() => setFormat(f)}
                className={cx(
                  'rounded-xl border-2 py-2 font-semibold',
                  format === f ? 'border-ink bg-ink text-white' : 'border-ink/10',
                )}
              >
                {f === 'story' ? 'Story 9:16' : 'Feed 4:5'}
              </button>
            ))}
          </div>
        </fieldset>
        {parts.length > 1 && (
          <fieldset>
            <legend className="mb-1.5 text-xs font-medium text-ink/65">
              Too many matches for one image: share each card
            </legend>
            <div className="flex flex-wrap gap-2">
              {parts.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={part === i}
                  onClick={() => setPicked({ fileName, part: i })}
                  className={cx(
                    'rounded-xl border-2 px-4 py-2 font-semibold',
                    part === i ? 'border-ink bg-ink text-white' : 'border-ink/10',
                  )}
                >
                  Card {i + 1}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-ink/65">Background</legend>
          <div className="grid grid-cols-3 gap-2">
            {templates.map(([t, label]) => (
              <button
                key={t}
                type="button"
                aria-pressed={!photoFills && template === t}
                onClick={() => {
                  if (photoFills) resetPhoto(null)
                  setTemplate(t)
                }}
                className={cx(
                  'rounded-xl border-2 py-2 font-semibold',
                  !photoFills && template === t ? 'border-ink bg-ink text-white' : 'border-ink/10',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink/20 py-3 font-semibold"
          >
            <ImagePlus className="size-4" aria-hidden /> {photo ? 'Change photo' : 'Use your photo'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) resetPhoto(await loadPhoto(f))
              e.target.value = ''
            }}
          />
          {photo && (
            <div className="mt-3 flex flex-col gap-2 rounded-xl bg-ink/5 p-3">
              <p className="text-xs text-ink/65">Drag the preview to move the photo, or use the sliders.</p>
              <Slider label="Zoom" min={1} max={3} value={zoom} onChange={setZoom} />
              <Slider label="Left – right" min={0} max={1} value={photoX} onChange={setPhotoX} />
              <Slider label="Up – down" min={0} max={1} value={photoY} onChange={setPhotoY} />
              <button
                type="button"
                onClick={() => resetPhoto(null)}
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-semibold text-live hover:bg-live/10"
              >
                <Trash2 className="size-4" aria-hidden /> Remove photo
              </button>
            </div>
          )}
          <p className="mt-2 text-xs text-ink/65">Your photo stays on this device; it is never uploaded.</p>
        </fieldset>
        <button
          type="button"
          disabled={!blob}
          onClick={share}
          className="inline-flex h-14 items-center justify-center gap-2 bg-ink text-lg font-bold text-white disabled:opacity-50"
        >
          <Share2 className="size-5" aria-hidden /> Share
        </button>
        <button
          type="button"
          disabled={!blob}
          onClick={download}
          className="inline-flex h-12 items-center justify-center gap-2 border-2 border-ink/15 font-bold disabled:opacity-50"
        >
          <Download className="size-5" aria-hidden /> Download PNG
        </button>
        {status && (
          <p role="status" className="text-sm text-ink/70">
            {status}
          </p>
        )}
      </div>
    </div>
  )
}

function Slider({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string
  min: number
  max: number
  value: number
  onChange: (v: number) => void
}) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={0.01}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-ink"
      />
    </label>
  )
}
