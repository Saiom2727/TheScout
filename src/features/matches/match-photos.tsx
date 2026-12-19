'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Trash2, X } from 'lucide-react'
import {
  MATCH_PHOTO_BUCKET,
  MAX_CAPTION,
  MAX_MATCH_PHOTOS,
  matchPhotoUrls,
  thumbPath,
} from '@/lib/match-photos'
import { createClient } from '@/lib/supabase/client'
import { LocalTime } from '@/ui/client'
import { confirmDialog } from '@/ui/confirm'
import { addMatchPhotos, deleteMatchPhoto } from './actions'
import type { MatchPhoto } from './queries'

const FULL_EDGE = 1600
const THUMB_EDGE = 480
const MAX_BYTES = 2 * 1024 * 1024

type Staged = { file: File; preview: string; caption: string }
type Encoded = { blob: Blob; thumb: Blob; ext: 'webp' | 'jpg'; width: number; height: number }

/** Draw `bmp` scaled to fit `edge`, as `type`. Null if the browser can't encode that type. */
async function encode(bmp: ImageBitmap, edge: number, type: string): Promise<Blob | null> {
  const scale = Math.min(1, edge / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.82))
  return blob && blob.type === type ? blob : null
}

/** Resize on the device: a ≤1600px photo and a ≤480px thumbnail, WebP (JPEG where WebP can't be made). */
async function prepare(file: File): Promise<Encoded> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const scale = Math.min(1, FULL_EDGE / Math.max(bmp.width, bmp.height))
    const width = Math.max(1, Math.round(bmp.width * scale))
    const height = Math.max(1, Math.round(bmp.height * scale))
    for (const [type, ext] of [
      ['image/webp', 'webp'],
      ['image/jpeg', 'jpg'],
    ] as const) {
      const blob = await encode(bmp, FULL_EDGE, type)
      const thumb = blob && (await encode(bmp, THUMB_EDGE, type))
      if (blob && thumb) return { blob, thumb, ext, width, height }
    }
    throw new Error('encode failed')
  } finally {
    bmp.close()
  }
}

/**
 * The match's photo album: a grid of thumbnails that open full size.
 * Squad members and match staff can add photos (several at once, each with
 * an optional caption); the uploader or a match admin can remove one.
 */
export function MatchPhotos({
  matchId,
  photos,
  canAdd,
  canModerate,
  meId,
}: {
  matchId: string
  photos: MatchPhoto[]
  canAdd: boolean
  canModerate: boolean
  meId: string | null
}) {
  const [staged, setStaged] = useState<Staged[] | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const left = MAX_MATCH_PHOTOS - photos.length

  function pick(files: File[]) {
    setMessage(null)
    const images = files.filter((f) => f.type.startsWith('image/'))
    if (!images.length) return setMessage({ ok: false, text: 'Pick image files.' })
    if (images.length > left)
      setMessage({
        ok: false,
        text: `A match can have ${MAX_MATCH_PHOTOS} photos, so only the first ${left} were added.`,
      })
    setStaged(
      images.slice(0, left).map((file) => ({ file, preview: URL.createObjectURL(file), caption: '' })),
    )
  }

  function closeStaging() {
    staged?.forEach((s) => URL.revokeObjectURL(s.preview))
    setStaged(null)
  }

  return (
    <section aria-labelledby="match-photos" className="rounded-3xl bg-white p-5 ring-1 ring-ink/5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="match-photos" className="font-display text-2xl font-extrabold uppercase">
          Photos
          {photos.length > 0 && (
            <span className="ml-2 align-middle text-sm font-bold text-ink/65">{photos.length}</span>
          )}
        </h2>
        {canAdd &&
          (left > 0 ? (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-bold text-white focus-within:ring-4 focus-within:ring-volt/60">
              <ImagePlus className="size-4" aria-hidden /> Add photos
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(e) => {
                  const files = [...(e.currentTarget.files ?? [])]
                  e.currentTarget.value = '' // so picking the same files again still fires
                  if (files.length) pick(files)
                }}
              />
            </label>
          ) : (
            <p className="text-sm text-ink/65">This match has the maximum of {MAX_MATCH_PHOTOS} photos.</p>
          ))}
      </div>

      {message && (
        <p
          role="status"
          className={
            message.ok ? 'mb-3 text-sm font-semibold text-success' : 'mb-3 text-sm font-semibold text-live'
          }
        >
          {message.text}
        </p>
      )}

      {photos.length === 0 ? (
        <p className="py-4 text-center text-sm text-ink/65">
          No photos yet. Players and match staff can add them.
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 sm:gap-2">
          {photos.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setOpen(i)}
                aria-label={`Open photo ${i + 1}${p.caption ? `: ${p.caption}` : ''}`}
                className="block aspect-square w-full overflow-hidden rounded-xl bg-ink/5 outline-none focus-visible:ring-4 focus-visible:ring-volt/60"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- public storage image, already resized */}
                <img
                  src={matchPhotoUrls(p.path).thumb}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="size-full object-cover transition hover:scale-105"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      {staged && (
        <StagingDialog
          matchId={matchId}
          staged={staged}
          onChange={setStaged}
          onClose={closeStaging}
          onDone={(text) => {
            closeStaging()
            setMessage({ ok: true, text })
          }}
        />
      )}
      {open !== null && photos[open] && (
        <Lightbox
          photos={photos}
          index={open}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
          canDelete={(p) => canModerate || (!!meId && p.uploaded_by === meId)}
          matchId={matchId}
          onDeleted={(text) => {
            setOpen(null)
            setMessage({ ok: true, text })
          }}
        />
      )}
    </section>
  )
}

/** Review the picked photos, add captions, then upload them all. */
function StagingDialog({
  matchId,
  staged,
  onChange,
  onClose,
  onDone,
}: {
  matchId: string
  staged: Staged[]
  onChange: (s: Staged[]) => void
  onClose: () => void
  onDone: (text: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => dialog.current?.showModal(), [])

  async function post() {
    setError(null)
    const supabase = createClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) return setError('Sign in first.')
    const uploaded: string[] = []
    const rows: { path: string; caption: string; width: number; height: number }[] = []
    try {
      for (const [i, s] of staged.entries()) {
        setProgress(`Uploading ${i + 1} of ${staged.length}…`)
        let img: Encoded
        try {
          img = await prepare(s.file)
        } catch {
          throw new Error(`Couldn’t read “${s.file.name}”. Try a JPG or PNG.`)
        }
        if (img.blob.size > MAX_BYTES) throw new Error(`“${s.file.name}” is too large even after resizing.`)
        // Timestamp + index: unique even for several files in the same millisecond.
        const path = `${matchId}/${auth.user.id}/${Date.now() * 10 + i}.${img.ext}`
        const type = img.ext === 'webp' ? 'image/webp' : 'image/jpeg'
        for (const [p, blob] of [
          [path, img.blob],
          [thumbPath(path), img.thumb],
        ] as const) {
          const { error } = await supabase.storage
            .from(MATCH_PHOTO_BUCKET)
            .upload(p, blob, { contentType: type, cacheControl: '31536000' })
          if (error) throw new Error('Couldn’t upload the photos. Try again.')
          uploaded.push(p)
        }
        rows.push({ path, caption: s.caption, width: img.width, height: img.height })
      }
      setProgress('Saving…')
      const res = await addMatchPhotos(matchId, rows)
      if (!res.ok) {
        // The action already removed the files it was given.
        uploaded.length = 0
        throw new Error(res.error)
      }
      onDone(res.message ?? 'Photos added.')
    } catch (e) {
      if (uploaded.length) await supabase.storage.from(MATCH_PHOTO_BUCKET).remove(uploaded)
      setError(e instanceof Error ? e.message : 'Couldn’t upload the photos. Try again.')
      setProgress(null)
    }
  }

  const busy = progress !== null
  return (
    <dialog
      ref={dialog}
      aria-labelledby="staging-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      className="m-auto w-[min(94vw,36rem)] rounded-3xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/60 backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[90dvh] flex-col gap-4 p-5 sm:p-6">
        <h2 id="staging-title" className="font-display text-xl font-extrabold uppercase">
          Add {staged.length === 1 ? 'photo' : `${staged.length} photos`}
        </h2>
        <ul className="-mx-1 flex flex-col gap-3 overflow-y-auto px-1">
          {staged.map((s, i) => (
            <li key={s.preview} className="flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
              <img src={s.preview} alt="" className="size-20 shrink-0 rounded-xl bg-ink/5 object-cover" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <label className="text-xs font-semibold text-ink/65" htmlFor={`caption-${i}`}>
                  Caption (optional)
                </label>
                <input
                  id={`caption-${i}`}
                  value={s.caption}
                  maxLength={MAX_CAPTION}
                  disabled={busy}
                  onChange={(e) => {
                    const caption = e.currentTarget.value
                    onChange(staged.map((x, j) => (j === i ? { ...x, caption } : x)))
                  }}
                  className="h-10 rounded-xl px-3 text-sm ring-1 ring-ink/15 focus:outline-none focus:ring-2 focus:ring-ink"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                aria-label={`Don’t add ${s.file.name}`}
                onClick={() => {
                  URL.revokeObjectURL(s.preview)
                  const rest = staged.filter((_, j) => j !== i)
                  if (rest.length) onChange(rest)
                  else onClose()
                }}
                className="grid size-9 shrink-0 place-items-center rounded-full text-ink/65 hover:bg-ink/5"
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-sm font-semibold text-live">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          {progress && (
            <p role="status" className="mr-auto text-sm text-ink/70">
              {progress}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-11 rounded-full px-5 text-sm font-bold text-ink/75 hover:bg-ink/5"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void post()}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-ink px-5 text-sm font-bold text-white hover:bg-ink-2 disabled:opacity-50"
          >
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Post {staged.length === 1 ? 'photo' : `${staged.length} photos`}
          </button>
        </div>
      </div>
    </dialog>
  )
}

/** Full-size viewer with previous/next (buttons, arrow keys) and delete. */
function Lightbox({
  photos,
  index,
  onIndex,
  onClose,
  canDelete,
  matchId,
  onDeleted,
}: {
  photos: MatchPhoto[]
  index: number
  onIndex: (i: number) => void
  onClose: () => void
  canDelete: (p: MatchPhoto) => boolean
  matchId: string
  onDeleted: (text: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const photo = photos[index]!
  const go = (d: number) => {
    setError(null)
    onIndex((index + d + photos.length) % photos.length)
  }
  const many = photos.length > 1

  return (
    <dialog
      ref={dialog}
      aria-label={`Photo ${index + 1} of ${photos.length}`}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => {
        if (!many) return
        if (e.key === 'ArrowLeft') go(-1)
        if (e.key === 'ArrowRight') go(1)
      }}
      className="m-auto max-h-none w-[min(96vw,64rem)] bg-transparent p-0 text-white backdrop:bg-ink/90"
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-white/80">
            {index + 1} / {photos.length}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="relative grid place-items-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- public storage image, already resized */}
          <img
            key={photo.id}
            src={matchPhotoUrls(photo.path).full}
            alt={photo.caption ?? `Match photo ${index + 1}`}
            width={photo.width}
            height={photo.height}
            className="max-h-[75dvh] w-auto max-w-full rounded-2xl object-contain"
          />
          {many && (
            <>
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label="Previous photo"
                className="absolute left-2 grid size-11 place-items-center rounded-full bg-ink/60 hover:bg-ink/80"
              >
                <ChevronLeft className="size-6" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                aria-label="Next photo"
                className="absolute right-2 grid size-11 place-items-center rounded-full bg-ink/60 hover:bg-ink/80"
              >
                <ChevronRight className="size-6" aria-hidden />
              </button>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {photo.caption && <p className="font-semibold [overflow-wrap:anywhere]">{photo.caption}</p>}
            <p className="text-sm text-white/70">
              {photo.uploader ? (
                <a href={`/u/${photo.uploader.handle}`} className="underline-offset-2 hover:underline">
                  {photo.uploader.display_name}
                </a>
              ) : (
                'Former member'
              )}{' '}
              · <LocalTime iso={photo.created_at} />
            </p>
          </div>
          {canDelete(photo) && (
            <button
              type="button"
              disabled={pending}
              onClick={async () => {
                if (!(await confirmDialog('Remove this photo from the match?', { confirmLabel: 'Remove' })))
                  return
                start(async () => {
                  const res = await deleteMatchPhoto(photo.id, matchId)
                  if (res.ok) onDeleted(res.message ?? 'Photo removed.')
                  else setError(res.error)
                })
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/30 hover:bg-live/80"
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="size-4" aria-hidden />
              )}
              Remove
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm font-semibold text-live">
            {error}
          </p>
        )}
      </div>
    </dialog>
  )
}
