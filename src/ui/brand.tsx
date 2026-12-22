import Link from 'next/link'

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2" aria-label="The Scout home">
      <span className="font-display text-2xl font-extrabold">The Scout</span>
    </Link>
  )
}

export function Card({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return <div className={`rounded-3xl border border-ink/10 bg-white ${className}`}>{children}</div>
}
