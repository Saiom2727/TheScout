import { cx } from './cx'
import { printOn, trimOf } from './kit'

/** The darker panel down one side of the shirt. */
function SidePanel({ color, right = false }: { color: string; right?: boolean }) {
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

/**
 * A close-up of a team's shirt, with its children printed on it. Give `away` for
 * a match: home colour on the left, away on the right (see matchKits). Lettering
 * is black or white to suit the home colour; colour the away side with printOn.
 */
export function Fabric({
  color,
  away,
  className,
  children,
  ...props
}: {
  color: string
  away?: string
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={cx('fabric theme-fixed', className)}
      style={{ backgroundColor: color, color: printOn(color) }}
    >
      {away && (
        <span aria-hidden className="absolute inset-y-0 right-0 -z-20 w-1/2" style={{ background: away }} />
      )}
      <SidePanel color={color} />
      <SidePanel color={away ?? color} right />
      {children}
    </div>
  )
}
