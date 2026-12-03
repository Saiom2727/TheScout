'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, ImagePlus, Share2 } from 'lucide-react'
import { cx } from '@/ui/cx'
import {
  ensureFonts,
  loadPhoto,
  renderCard,
  SIZES,
  type CardData,
  type CardFormat,
  type CardTemplate,
} from './render'

/**
 * Share Card Studio. The PNG is rendered ahead of time whenever an option
 * changes, so the Share button can call navigator.share immediately inside
 * the tap (iOS drops "user activation" during slow work, W2).
 */
export function ShareStudio({ data, fileName }: { data: CardData; fileName: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [format, setFormat] = useState<CardFormat>('story')
  const [template, setTemplate] = useState<CardTemplate>('ink')
  const [photo, setPhoto] = useState<ImageBitmap | null>(null)
  const [photoY, setPhotoY] = useState(0.5)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      await ensureFonts()
      if (cancelled || !canvasRef.current) return
      await renderCard(canvasRef.current, data, { format, template, photo, photoY })
      canvasRef.current.toBlob((b) => !cancelled && setBlob(b), 'image/png')
    })()
    return () => {
      cancelled = true
    }
  }, [data, format, template, photo, photoY])

  const file = () => (blob ? new File([blob], `${fileName}-${format}.png`, { type: 'image/png' }) : null)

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

  const { w, h } = SIZES[format]
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="flex justify-center rounded-3xl bg-ink/5 p-4">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="Share card preview"
          className="h-auto max-h-[70vh] w-auto max-w-full rounded-xl shadow-xl"
          style={{ aspectRatio: `${w} / ${h}` }}
        />
      </div>
      <div className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-ink/65">Format</legend>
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
        <fieldset>
          <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-ink/65">
            Background
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {(['ink', 'volt', 'paper'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={!photo && template === t}
                onClick={() => {
                  setPhoto(null)
                  setTemplate(t)
                }}
                className={cx(
                  'rounded-xl border-2 py-2 font-semibold capitalize',
                  !photo && template === t ? 'border-ink bg-ink text-white' : 'border-ink/10',
                )}
              >
                {t}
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
              if (f) setPhoto(await loadPhoto(f))
              e.target.value = ''
            }}
          />
          {photo && (
            <label className="mt-3 block text-sm font-semibold">
              Photo position
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={photoY}
                onChange={(e) => setPhotoY(Number(e.target.value))}
                className="w-full"
              />
            </label>
          )}
          <p className="mt-2 text-xs text-ink/65">Your photo stays on this device; it is never uploaded.</p>
        </fieldset>
        <button
          type="button"
          disabled={!blob}
          onClick={share}
          className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-volt font-display text-lg font-bold uppercase text-ink disabled:opacity-50"
        >
          <Share2 className="size-5" aria-hidden /> Share
        </button>
        <button
          type="button"
          disabled={!blob}
          onClick={download}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full border-2 border-ink/15 font-bold disabled:opacity-50"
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
