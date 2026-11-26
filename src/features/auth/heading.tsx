export function AuthHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-8">
      <h1 className="font-display text-5xl font-extrabold uppercase italic leading-none tracking-tight">
        {title}
      </h1>
      {subtitle && <p className="mt-3 text-ink/65">{subtitle}</p>}
    </div>
  )
}
