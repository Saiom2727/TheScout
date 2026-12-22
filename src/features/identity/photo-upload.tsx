'use client'

import { useCallback, useRef, useState, useTransition } from 'react'
import { Camera, Crop, Loader2, Trash2 } from 'lucide-react'
import { AVATAR_BUCKET, isTileLogo } from '@/lib/avatar'
import { TeamBadge } from '@/ui/team-badge'
import { createClient } from '@/lib/supabase/client'
import { Avatar } from '@/ui/misc'
import type { Paint } from '@/ui/kit'
import type { ActionResult } from '@/lib/result'
import { setAvatar } from './actions'
import { ImageCropper } from './image-cropper'

const SIZE = 512

/**
 * Upload a square photo into the uploader's own storage folder, then save it
 * with `save` (default: your profile photo). Also used for team pictures.
 * Picking a file (or "Adjust" on the current one) opens a crop editor; the
 * result is a 512px square made on the device: a WebP photo, or for a team
 * logo a flat PNG tile on the background picked in the editor. `cover`
 * photos always fill the frame; `contain` logos can also be shrunk.
 */
export function PhotoUpload({
  userId,
  name,
  color,
  badge,
  shortName,
  current,
  save = setAvatar,
  fileStem = 'avatar',
  title = 'Profile photo',
  square = false,
  fit = 'cover',
  hint = 'Position and zoom it after picking; resized on your device before upload.',
}: {
  userId: string
  name: string
  color: string
  /** A team's kit: with no logo yet, its badge is shown instead of plain initials. */
  badge?: Paint
  shortName?: string | null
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
  const [previewTile, setPreviewTile] = useState(() => isTileLogo(current))
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<Blob | null>(null)
  const [, start] = useTransition()
  const noun = fileStem === 'team' ? 'logo' : 'photo'

  const cropError = useCallback((text: string) => {
    setEditing(null)
    setMessage({ ok: false, text })
  }, [])

  /** Re-open the editor on the image already saved. */
  async function adjust() {
    if (!preview) return
    setMessage(null)
    setBusy(true)
    try {
      const res = await fetch(preview)
      if (!res.ok) throw new Error(String(res.status))
      setEditing(await res.blob())
    } catch {
      setMessage({ ok: false, text: `Couldn’t load the current ${noun}. Upload it again instead.` })
    } finally {
      setBusy(false)
    }
  }

  async function upload(blob: Blob) {
    setEditing(null)
    setMessage(null)
    setBusy(true)
    try {
      // Logos are flat PNG tiles; the .png tells TeamBadge to show them edge to edge.
      const ext = fileStem === 'team' ? 'png' : 'webp'
      const path = `${userId}/${fileStem}-${Date.now()}.${ext}`
      const supabase = createClient()
      const { error } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, blob, { contentType: `image/${ext}`, cacheControl: '31536000' })
      if (error) throw error
      const res = await save(path)
      if (!res.ok) {
        await supabase.storage.from(AVATAR_BUCKET).remove([path])
        return setMessage({ ok: false, text: res.error })
      }
      setPreview(URL.createObjectURL(blob))
      setPreviewTile(ext === 'png')
      setMessage({ ok: true, text: fileStem === 'team' ? 'Logo updated.' : 'Photo updated.' })
    } catch {
      setMessage({ ok: false, text: 'Couldn’t upload that image. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mb-8 flex items-center gap-5 rounded-3xl bg-white p-5 ring-1 ring-ink/10">
      <div className="relative shrink-0">
        {fit === 'contain' && preview ? (
          <span aria-hidden className="shrink-0">
            <TeamBadge name={name} logoUrl={preview} tile={previewTile} size="xl" />
          </span>
        ) : badge && !preview ? (
          <span aria-hidden className="shrink-0">
            <TeamBadge name={name} shortName={shortName} color={badge} size="xl" />
          </span>
        ) : (
          <Avatar name={name} color={color} src={preview} size="xl" square={square} />
        )}
        {busy && (
          <span
            className={`absolute inset-0 grid place-items-center bg-ink/50 ${square ? 'rounded-2xl' : ''}`}
          >
            <Loader2 className="size-6 animate-spin text-white" aria-hidden />
          </span>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <p className="font-display text-lg font-extrabold">{title}</p>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 bg-ink px-4 py-2 text-sm font-bold text-white focus-within:ring-4 focus-within:ring-ink/20">
            <Camera className="size-4" aria-hidden />
            {preview ? `Change ${noun}` : `Upload ${noun}`}
            <input
              ref={input}
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                const f = e.currentTarget.files?.[0]
                e.currentTarget.value = '' // so picking the same file again still fires
                if (!f) return
                if (!f.type.startsWith('image/'))
                  return setMessage({ ok: false, text: 'Pick an image file.' })
                setMessage(null)
                setEditing(f)
              }}
            />
          </label>
          {preview && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void adjust()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-ink/80 ring-1 ring-ink/15 hover:bg-ink/5"
            >
              <Crop className="size-4" aria-hidden /> Adjust
            </button>
          )}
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
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-live hover:bg-live/10"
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
      {editing && (
        <ImageCropper
          source={editing}
          fit={fit}
          size={SIZE}
          kind={noun}
          name={name}
          color={color}
          onCancel={() => setEditing(null)}
          onConfirm={(blob) => void upload(blob)}
          onError={cropError}
        />
      )}
    </section>
  )
}
