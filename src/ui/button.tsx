import Link from 'next/link'
import { cx } from './cx'

export type ButtonVariant = 'primary' | 'volt' | 'secondary' | 'outlineLight' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-2 rounded-full font-display font-bold uppercase tracking-wide ' +
  'transition-[background-color,border-color,transform] active:scale-[0.98] ' +
  'disabled:pointer-events-none disabled:opacity-50'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-white hover:bg-ink-2',
  volt: 'bg-volt text-ink hover:bg-volt-dim',
  secondary: 'border-2 border-ink/15 bg-white text-ink hover:border-ink/40',
  // For dark backgrounds (hero, scoreboards)
  outlineLight: 'border-2 border-white/25 bg-transparent text-white hover:border-white/60',
  ghost: 'text-ink/70 hover:bg-ink/5 hover:text-ink normal-case font-sans font-semibold tracking-normal',
  danger: 'border-2 border-live/30 bg-white text-live hover:border-live',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-11 px-6 text-base',
  lg: 'h-14 px-8 text-lg',
}

export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string,
) {
  return cx(base, variants[variant], sizes[size], className)
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
}

export function Button({ variant, size, className, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />
}

type ButtonLinkProps = React.ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, size, className)} {...props} />
}
