export const dynamic = 'force-static'

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-ink p-6 text-center text-white">
      <p className="font-display text-sm font-bold uppercase tracking-[0.3em] text-volt">Offline</p>
      <h1 className="font-display text-4xl font-extrabold uppercase italic">No connection</h1>
      <p className="max-w-xs text-white/75">Live scores need the internet. Reconnect and try again.</p>
    </main>
  )
}
