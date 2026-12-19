export const dynamic = 'force-static'

// The service worker serves this page in place of the one that failed to load,
// so reloading retries the original URL. Plain inline script: this HTML is
// cached at install, and after a deploy its JS chunks may no longer exist.
const retryScript = `
(function () {
  var b = document.getElementById('offline-retry');
  if (b) b.addEventListener('click', function () { location.reload(); });
  window.addEventListener('online', function () { location.reload(); });
})();
`

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-ink p-6 text-center text-white">
      <p className="font-display text-sm font-bold uppercase tracking-[0.3em] text-volt">Offline</p>
      <h1 className="font-display text-4xl font-extrabold uppercase italic">No connection</h1>
      <p className="max-w-xs text-white/75">Live scores need the internet. Reconnect and try again.</p>
      <button
        id="offline-retry"
        type="button"
        className="mt-2 h-11 rounded-full bg-volt px-6 text-sm font-bold text-ink"
      >
        Try again
      </button>
      <script dangerouslySetInnerHTML={{ __html: retryScript }} />
    </main>
  )
}
