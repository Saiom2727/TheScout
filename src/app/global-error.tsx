'use client' // Replaces the root layout when it fails, so it renders its own <html>.

export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: 'system-ui, sans-serif',
          background: '#f4f4ef',
          color: '#0c0d10',
          padding: '4rem 1rem',
        }}
      >
        <main style={{ maxWidth: 560, margin: '0 auto' }}>
          <h1 style={{ fontSize: 32, fontWeight: 800, textTransform: 'uppercase' }}>Something went wrong</h1>
          <p>The Scout couldn’t load. Try again in a moment.</p>
          {error.digest && (
            <p style={{ fontFamily: 'monospace', fontSize: 12, opacity: 0.5 }}>Ref: {error.digest}</p>
          )}
          <button
            onClick={() => unstable_retry()}
            style={{
              marginTop: 16,
              padding: '10px 20px',
              borderRadius: 999,
              background: '#0c0d10',
              color: '#fff',
              border: 0,
              fontWeight: 700,
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  )
}
