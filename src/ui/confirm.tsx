'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { AlertTriangle } from 'lucide-react'
import { cx } from './cx'

/**
 * Themed replacement for window.confirm(). Call `confirmDialog(...)` from
 * any client code and await the answer; <ConfirmHost /> (mounted once in
 * the root layout) shows it in a native <dialog>, so focus is trapped and
 * Esc cancels.
 */
export type ConfirmOptions = {
  title?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Red confirm button, for deleting/removing things. */
  danger?: boolean
}

type Request = ConfirmOptions & { message: string; resolve: (ok: boolean) => void }

let current: Request | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Guess "danger" from the wording so existing confirm texts need no extra option. */
const DANGER = /\b(delete|remove|cancel|reset|leave|turn off|replace)/i

export function confirmDialog(message: string, opts: ConfirmOptions = {}): Promise<boolean> {
  current?.resolve(false) // only one at a time
  return new Promise((resolve) => {
    current = { message, ...opts, danger: opts.danger ?? DANGER.test(message), resolve }
    emit()
  })
}

function answer(ok: boolean) {
  const req = current
  current = null
  emit()
  req?.resolve(ok)
}

export function ConfirmHost() {
  const req = useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => current,
    () => null,
  )
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (req && !d.open) d.showModal()
    if (!req && d.open) d.close()
  }, [req])

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
      onCancel={(e) => {
        e.preventDefault()
        answer(false)
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) answer(false) // click on the backdrop
      }}
      className="m-auto w-[min(92vw,26rem)] rounded-3xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/60 backdrop:backdrop-blur-sm"
    >
      {req && (
        <div className="flex flex-col gap-4 p-6">
          <div className="flex items-start gap-3">
            <span
              className={cx(
                'grid size-10 shrink-0 place-items-center rounded-full',
                req.danger ? 'bg-live/10 text-live' : 'bg-volt text-ink',
              )}
              aria-hidden
            >
              <AlertTriangle className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 id="confirm-title" className="font-display text-xl font-extrabold uppercase leading-tight">
                {req.title ?? 'Are you sure?'}
              </h2>
              <p id="confirm-message" className="mt-1 text-sm text-ink/75">
                {req.message}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => answer(false)}
              className="h-11 rounded-full px-5 text-sm font-bold text-ink/75 hover:bg-ink/5"
            >
              {req.cancelLabel ?? 'Cancel'}
            </button>
            <button
              type="button"
              data-confirm-ok
              onClick={() => answer(true)}
              className={cx(
                'h-11 rounded-full px-5 text-sm font-bold',
                req.danger ? 'bg-live text-white hover:bg-live/90' : 'bg-ink text-white hover:bg-ink-2',
              )}
            >
              {req.confirmLabel ?? (req.danger ? 'Yes, do it' : 'Continue')}
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}
