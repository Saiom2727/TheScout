'use client'

/* eslint-disable @next/next/no-img-element -- previews of user-uploaded logos */
import { useEffect, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'

export type ActionState = { error?: string; ok?: string } | undefined

export function SubmitButton({
  children,
  pendingText,
  className = 'btn-primary',
}: {
  children: React.ReactNode
  pendingText?: string
  className?: string
}) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending && <Loader2 className="size-4 animate-spin" />}
      {pending ? pendingText ?? 'Saving…' : children}
    </button>
  )
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state) return null
  if (state.error)
    return (
      <p role="alert" className="rounded-xl bg-live/10 px-4 py-3 text-sm font-semibold text-live">
        {state.error}
      </p>
    )
  if (state.ok)
    return <p className="rounded-xl bg-volt/40 px-4 py-3 text-sm font-semibold text-ink">{state.ok}</p>
  return null
}

/**
 * Uploads an image to the public "logos" bucket under the user's folder
 * and puts the public URL into a hidden input named `name`.
 */
export function LogoUpload({
  name = 'logo_url',
  defaultValue,
  label = 'Logo',
}: {
  name?: string
  defaultValue?: string | null
  label?: string
}) {
  const [url, setUrl] = useState(defaultValue ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  async function onFile(file: File) {
    setError('')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Use a PNG, JPG or WebP image.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Keep it under 2 MB.')
      return
    }
    setBusy(true)
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setError('Sign in to upload.')
      setBusy(false)
      return
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`
    const { error: upErr } = await supabase.storage.from('logos').upload(path, file, {
      cacheControl: '31536000',
      contentType: file.type,
    })
    if (upErr) {
      setError(upErr.message)
    } else {
      setUrl(supabase.storage.from('logos').getPublicUrl(path).data.publicUrl)
    }
    setBusy(false)
  }

  return (
    <div>
      <span className="field-label">{label}</span>
      <input type="hidden" name={name} value={url} />
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-ink/15 bg-white text-ink/40 transition-colors hover:border-ink/40 hover:text-ink"
        >
          {busy ? (
            <Loader2 className="size-5 animate-spin" />
          ) : url ? (
            <img src={url} alt="" className="size-full object-contain p-1.5" />
          ) : (
            <ImagePlus className="size-5" />
          )}
        </button>
        <div className="text-sm">
          <button type="button" onClick={() => inputRef.current?.click()} className="font-semibold underline underline-offset-4">
            {url ? 'Change image' : 'Upload image'}
          </button>
          {url && (
            <button type="button" onClick={() => setUrl('')} className="ml-3 inline-flex items-center gap-1 text-ink/50 hover:text-live">
              <X className="size-3.5" /> Remove
            </button>
          )}
          <p className="text-xs text-ink/40">PNG, JPG or WebP · max 2 MB. Optional.</p>
          {error && <p className="text-xs font-semibold text-live">{error}</p>}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onFile(f)
          e.target.value = ''
        }}
      />
    </div>
  )
}

const SWATCHES = ['#0c0d10', '#e11d48', '#ea580c', '#facc15', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#db2777', '#ffffff']

export function ColorPicker({ name = 'primary_color', defaultValue = '#0c0d10', label = 'Team colour' }: { name?: string; defaultValue?: string; label?: string }) {
  const [color, setColor] = useState(defaultValue)
  return (
    <div>
      <span className="field-label">{label}</span>
      <input type="hidden" name={name} value={color} />
      <div className="flex flex-wrap items-center gap-2">
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Colour ${c}`}
            onClick={() => setColor(c)}
            className={`size-8 rounded-full ring-1 ring-ink/15 transition-transform hover:scale-110 ${
              color.toLowerCase() === c ? 'outline-2 outline-offset-2 outline-ink' : ''
            }`}
            style={{ background: c }}
          />
        ))}
        <label className="relative grid size-8 cursor-pointer place-items-center rounded-full bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)] ring-1 ring-ink/15" title="Custom colour">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
      </div>
    </div>
  )
}

/**
 * Sends the browser's timezone offset so the server can turn
 * <input type="datetime-local"> values into correct UTC times.
 */
export function TzField() {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.value = String(new Date().getTimezoneOffset())
  }, [])
  return <input ref={ref} type="hidden" name="tz_offset" defaultValue="0" />
}

/** Renders a timestamp in the viewer's own timezone (server shows UTC until hydrated). */
export function LocalTime({ iso, mode = 'datetime' }: { iso: string | null; mode?: 'datetime' | 'time' | 'day' }) {
  const [text, setText] = useState(() => fmt(iso, mode, 'UTC'))
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- timezone is only known in the browser
    setText(fmt(iso, mode))
  }, [iso, mode])
  return <time dateTime={iso ?? undefined}>{text}</time>
}

function fmt(iso: string | null, mode: 'datetime' | 'time' | 'day', timeZone?: string) {
  if (!iso) return 'TBD'
  const d = new Date(iso)
  const opts: Intl.DateTimeFormatOptions =
    mode === 'time'
      ? { hour: '2-digit', minute: '2-digit', timeZone }
      : mode === 'day'
        ? { weekday: 'short', day: 'numeric', month: 'short', timeZone }
        : { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone }
  return new Intl.DateTimeFormat('en-GB', opts).format(d)
}

/** datetime-local input pre-filled in the viewer's timezone (set after mount). */
export function LocalDateTimeInput({ iso, ...props }: { iso: string | null } & React.InputHTMLAttributes<HTMLInputElement>) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!ref.current || !iso) return
    const d = new Date(iso)
    const pad = (n: number) => String(n).padStart(2, '0')
    ref.current.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }, [iso])
  return <input ref={ref} type="datetime-local" {...props} />
}
