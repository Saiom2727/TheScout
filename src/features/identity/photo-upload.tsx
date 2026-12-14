'use client'

import { useRef, useState, useTransition } from 'react'
import { Camera, Loader2, Trash2 } from 'lucide-react'
import { AVATAR_BUCKET } from '@/lib/avatar'
import { createClient } from '@/lib/supabase/client'
import { Avatar } from '@/ui/misc'
import type { ActionResult } from '@/lib/result'
import { setAvatar } from './actions'

const SIZE = 512

/**
 * Shrink to a 512px square WebP in the browser (no full-size upload).
 * `cover` centre-crops (photos); `contain` keeps the whole image on a
 * transparent square (logos and crests).
 */
async function toAvatarBlob(file: File, fit: 'cover' | 'contain'): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.imageSmoothingQuality = 'high'
  if (fit === 'contain') {
    const scale = Math.min(SIZE / bmp.width, SIZE / bmp.height)
    const w = bmp.width * scale
    const h = bmp.height * scale
    ctx.drawImage(bmp, (SIZE - w) / 2, (SIZE - h) / 2, w, h)
  } else {
    const side = Math.min(bmp.width, bmp.height)
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
  }
  bmp.close()
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.85))
  if (!blob) throw new Error('encode failed')
  return blob
}

/**
 * Upload a square photo into the uploader's own storage folder, then save it
 * with `save` (default: your profile photo). Also used for team pictures.
 */
export function PhotoUpload({
  userId,
  name,
  color,
  current,
  save = setAvatar,
  fileStem = 'avatar',
  title = 'Profile photo',
  square = false,
  fit = 'cover',
  hint = 'Square crop, resized on your device before upload.',
}: {
  userId: string
  name: string
  color: string
  current: string | null
  save?: (path: string | null) => Promise<ActionResult>
  fileStem?: 'avatar' | 'team'
  title?: string
  square?: boolean
  fit?: 'cover' | 'contain'
  hint?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(current)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [, start] = useTransition()

  async function upload(file: File) {
    setMessage(null)
    if (!file.type.startsWith('image/')) return setMessage({ ok: false, text: 'Pick an image file.' })
    setBusy(true)
    try {
      const blob = await toAvatarBlob(file, fit)
      const path = `${userId}/${fileStem}-${Date.now()}.webp`
      const supabase = createClient()
      const { error } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' })
      if (error) throw error
      const res = await save(path)
      if (!res.ok) {
        await supabase.storage.from(AVATAR_BUCKET).remove([path])
        return setMessage({ ok: false, text: res.error })
      }
      setPreview(URL.createObjectURL(blob))
      setMessage({ ok: true, text: fileStem === 'team' ? 'Logo updated.' : 'Photo updated.' })
    } catch {
      setMessage({ ok: false, text: 'Couldn’t use that image. Try a JPG or PNG.' })
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <section className="mb-8 flex items-center gap-5 rounded-3xl bg-white p-5 ring-1 ring-ink/5">
      <div className="relative">
        {fit === 'contain' && preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local preview / public storage image
          <img
            src={preview}
            alt=""
            aria-hidden
            className="size-24 rounded-2xl bg-white object-contain p-2 ring-1 ring-ink/10"
          />
        ) : (
          <Avatar name={name} color={color} src={preview} size="xl" square={square} />
        )}
        {busy && (
          <span
            className={`absolute inset-0 grid place-items-center bg-ink/50 ${square ? 'rounded-2xl' : 'rounded-full'}`}
          >
            <Loader2 className="size-6 animate-spin text-white" aria-hidden />
          </span>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <p className="font-display text-lg font-extrabold uppercase">{title}</p>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-bold text-white focus-within:ring-4 focus-within:ring-volt/60">
            <Camera className="size-4" aria-hidden />
            {preview
              ? `Change ${fileStem === 'team' ? 'logo' : 'photo'}`
              : `Upload ${fileStem === 'team' ? 'logo' : 'photo'}`}
            <input
              ref={input}
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                const f = e.currentTarget.files?.[0]
                if (f) void upload(f)
              }}
            />
          </label>
          {preview && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                start(async () => {
                  const res = await save(null)
                  if (res.ok) setPreview(null)
                  setMessage(
                    res.ok ? { ok: true, text: res.message ?? 'Removed.' } : { ok: false, text: res.error },
                  )
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-live hover:bg-live/10"
            >
              <Trash2 className="size-4" aria-hidden /> Remove
            </button>
          )}
        </div>
        <p className="text-xs text-ink/65">{hint}</p>
        {message && (
          <p
            role="status"
            className={message.ok ? 'text-sm font-semibold text-success' : 'text-sm font-semibold text-live'}
          >
            {message.text}
          </p>
        )}
      </div>
    </section>
  )
}
