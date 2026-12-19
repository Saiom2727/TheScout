'use client'

import { useEffect, useState } from 'react'
import { Download, Share, SquarePlus, X } from 'lucide-react'

type InstallEvent = Event & { prompt: () => Promise<void> }

/**
 * iPhone/iPad only: 'browser' when the page can be added to the Home Screen
 * from the Share menu (Safari, and Chrome/Edge/Firefox on iOS 16.4+),
 * 'in-app' inside apps' own browsers (Instagram, Facebook…), which can't.
 * iPadOS reports itself as a Mac, so a Mac with a touch screen counts too.
 */
function iosKind(): 'browser' | 'in-app' | null {
  const ua = navigator.userAgent
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  if (!ios) return null
  return /FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|Snapchat|Line\/|MicroMessenger|TikTok|musical_ly|Twitter/i.test(
    ua,
  )
    ? 'in-app'
    : 'browser'
}

/** Registers the service worker (production only) and offers installation. */
export function PwaSupport() {
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null)
  // iOS has no install API: the person adds the page from the Share menu,
  // so there we show the steps instead of an Install button.
  const [ios, setIos] = useState<'browser' | 'in-app' | null>(null)
  const [steps, setSteps] = useState(false)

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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- platform is only known in the browser
    setIos(iosKind())
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  const dismiss = () => {
    setInstallEvent(null)
    setIos(null)
    try {
      localStorage.setItem('scout-install-dismissed', '1')
    } catch {}
  }

  if (!installEvent && !ios) return null
  return (
    <div
      role="dialog"
      aria-label="Install The Scout"
      className="fixed inset-x-3 bottom-[calc(6rem_+_env(safe-area-inset-bottom))] z-50 rounded-2xl bg-ink p-4 text-white shadow-xl md:bottom-6 md:left-auto md:right-6 md:max-w-sm"
    >
      <div className="flex items-center gap-3">
        <Download className="size-5 shrink-0 text-volt" aria-hidden />
        <p className="flex-1 text-sm">
          {installEvent
            ? 'Install The Scout for one-tap scoring and live results.'
            : ios === 'in-app'
              ? 'To add The Scout to your Home Screen, open this page in Safari first.'
              : 'Add The Scout to your Home Screen for one-tap scoring and live results.'}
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
        {ios === 'browser' && !steps && (
          <button
            type="button"
            aria-expanded={steps}
            onClick={() => setSteps(true)}
            className="shrink-0 rounded-full bg-volt px-3 py-1.5 text-sm font-bold text-ink"
          >
            Show me how
          </button>
        )}
        <button
          type="button"
          aria-label="Dismiss"
          onClick={dismiss}
          className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-white/10"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {ios === 'in-app' && (
        <p className="mt-2 pl-8 text-xs text-white/70">
          Tap the <span aria-hidden>•••</span> or compass button in this app and choose “Open in Safari” (or
          “Open in browser”).
        </p>
      )}
      {ios === 'browser' && steps && (
        <ol className="mt-3 flex flex-col gap-2.5 pl-8 text-sm">
          <li className="flex items-center gap-2">
            <StepNo n={1} />
            <span>
              Tap the Share button <Share className="inline size-4 -translate-y-0.5 text-volt" aria-hidden />{' '}
              in the toolbar. If you can’t see it, tap <span aria-hidden>•••</span>
              <span className="sr-only">the More button</span> first.
            </span>
          </li>
          <li className="flex items-center gap-2">
            <StepNo n={2} />
            <span>
              Scroll down and tap “Add to Home Screen”{' '}
              <SquarePlus className="inline size-4 -translate-y-0.5 text-volt" aria-hidden />
            </span>
          </li>
          <li className="flex items-center gap-2">
            <StepNo n={3} />
            <span>Tap “Add”. The Scout opens from your Home Screen like an app.</span>
          </li>
        </ol>
      )}
    </div>
  )
}

function StepNo({ n }: { n: number }) {
  return (
    <span
      className="grid size-5 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-bold"
      aria-hidden
    >
      {n}
    </span>
  )
}
