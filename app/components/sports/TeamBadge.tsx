/* eslint-disable @next/next/no-img-element -- user-uploaded logos from Supabase Storage */
import { initials, readableOn } from '@/lib/sports/format'

type Props = {
  name: string
  shortName?: string | null
  logoUrl?: string | null
  color?: string | null
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

const SIZES = {
  xs: 'size-6 text-[9px] rounded-md',
  sm: 'size-8 text-[11px] rounded-lg',
  md: 'size-11 text-sm rounded-xl',
  lg: 'size-16 text-xl rounded-2xl',
  xl: 'size-24 sm:size-28 text-3xl rounded-3xl',
}

/** Team / tournament crest: uploaded logo, or a monogram in the team colour. */
export default function TeamBadge({ name, shortName, logoUrl, color, size = 'md', className = '' }: Props) {
  const bg = color || '#111111'
  if (logoUrl) {
    return (
      <span className={`${SIZES[size]} inline-grid shrink-0 place-items-center overflow-hidden bg-white ring-1 ring-ink/10 ${className}`}>
        <img src={logoUrl} alt={`${name} logo`} className="size-full object-contain p-[12%]" loading="lazy" />
      </span>
    )
  }
  return (
    <span
      aria-label={`${name} badge`}
      className={`${SIZES[size]} inline-grid shrink-0 place-items-center font-display font-extrabold italic leading-none tracking-tight ring-1 ring-ink/10 ${className}`}
      style={{ background: bg, color: readableOn(bg) }}
    >
      {initials(name, shortName)}
    </span>
  )
}
