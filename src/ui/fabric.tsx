import { cx } from './cx'
import { asKit, PATTERNS, printOn, trimOf, type Paint } from './kit'

/** The darker panel down one side of the shirt. */
function SidePanel({ color, right = false }: { color: Paint; right?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 30 100"
      preserveAspectRatio="none"
      className={cx('absolute inset-y-0 -z-10 h-full w-[26px]', right ? 'right-0 -scale-x-100' : 'left-0')}
    >
      <path d="M0 0H20C30 40 24 70 14 100H0Z" fill={trimOf(color)} />
    </svg>
  )
}

/** A kit's second colour, stretched over its positioned parent. Draws nothing for a plain kit. */
export function PatternLayer({ paint, className }: { paint: Paint; className?: string }) {
  const { second, pattern } = asKit(paint)
  if (pattern === 'plain') return null
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      // Squares and diagonals keep their shape; straight bands stretch to fit.
      preserveAspectRatio={pattern === 'checks' ? 'xMidYMid slice' : 'none'}
      className={cx('absolute h-full', className)}
    >
      <path d={PATTERNS[pattern].path} fill={second} />
    </svg>
  )
}

/**
 * A close-up of a team's shirt, with its children printed on it. Give `away` for
 * a match: home colour on the left, away on the right (see matchKits). Lettering
 * is black or white to suit the home kit; give the away side (and any lettering on
 * a patterned kit) printStyle.
 */
export function Fabric({
  color,
  away,
  className,
  children,
  ...props
}: {
  color: Paint
  away?: Paint
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'color'>) {
  return (
    <div
      {...props}
      className={cx('fabric theme-fixed', className)}
      style={{ backgroundColor: asKit(color).color, color: printOn(color) }}
    >
      {away && (
        <span
          aria-hidden
          className="absolute inset-y-0 right-0 -z-20 w-1/2"
          style={{ background: asKit(away).color }}
        />
      )}
      <PatternLayer paint={color} className={cx('inset-y-0 left-0 -z-20', away ? 'w-1/2' : 'w-full')} />
      {away && <PatternLayer paint={away} className="inset-y-0 right-0 -z-20 w-1/2" />}
      <SidePanel color={color} />
      <SidePanel color={away ?? color} right />
      {children}
    </div>
  )
}
