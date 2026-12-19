// The Scout service worker (blueprint W6): caches ONLY static assets and an
// offline page. Pages, API and live data always go to the network, so a
// cached score can never be shown.
const CACHE = 'scout-static-v3'
const OFFLINE = '/offline'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.add(OFFLINE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  const isStatic = url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')
  if (isStatic) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            // Copy the response before the page reads its body: cloning it
            // later (after an await) throws "body is already used".
            if (res.ok) {
              const copy = res.clone()
              event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)))
            }
            return res
          }),
      ),
    )
    return
  }
  if (request.mode === 'navigate') {
    // A single failed fetch is often a blip (connection reset, Wi-Fi ↔ mobile
    // handover), not being offline. Retry once before showing the offline page.
    event.respondWith(
      fetch(request)
        .catch(() => new Promise((r) => setTimeout(r, 400)).then(() => fetch(request)))
        .catch(() => caches.match(OFFLINE)),
    )
  }
})
