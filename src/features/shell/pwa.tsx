'use client'

import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'

type InstallEvent = Event & { prompt: () => Promise<void> }

/** Registers the service worker (production only) and offers installation. */
export function PwaSupport() {
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null)
  const [showIosHint, setShowIosHint] = useState(false)

  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    let dismissed = false
    try {
      dismissed = localStorage.getItem('scout-install-dismissed') === '1'
    } catch {}
    if (standalone || dismissed) return

    // Keep the event for our own Install button. No preventDefault(): that
    // only makes Chrome log "Banner not shown" when the user ignores ours.
    const onPrompt = (e: Event) => setInstallEvent(e as InstallEvent)
    window.addEventListener('beforeinstallprompt', onPrompt)
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- platform is only known in the browser
    if (isIos) setShowIosHint(true)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  const dismiss = () => {
    setInstallEvent(null)
    setShowIosHint(false)
    try {
      localStorage.setItem('scout-install-dismissed', '1')
    } catch {}
  }

  if (!installEvent && !showIosHint) return null
  return (
    <div
      role="dialog"
      aria-label="Install The Scout"
      className="fixed inset-x-3 bottom-24 z-50 flex items-center gap-3 rounded-2xl bg-ink p-4 text-white shadow-xl md:bottom-6 md:left-auto md:right-6 md:max-w-sm"
    >
      <Download className="size-5 shrink-0 text-volt" aria-hidden />
      <p className="flex-1 text-sm">
        {installEvent
          ? 'Install The Scout for one-tap scoring and live results.'
          : 'Install: tap Share, then “Add to Home Screen”.'}
      </p>
      {installEvent && (
        <button
          type="button"
          onClick={() => void installEvent.prompt().finally(dismiss)}
          className="rounded-full bg-volt px-3 py-1.5 text-sm font-bold text-ink"
        >
          Install
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={dismiss}
        className="grid size-8 place-items-center rounded-full hover:bg-white/10"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  )
}
