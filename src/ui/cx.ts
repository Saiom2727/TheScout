import { twMerge } from 'tailwind-merge'

/**
 * Joins class names, skipping falsy values, and resolves Tailwind conflicts so
 * the LAST class wins (e.g. cx('bg-white', 'bg-transparent') → 'bg-transparent').
 * Without this, overriding a component's classes from outside is unreliable.
 */
export function cx(...classes: (string | false | null | undefined)[]) {
  return twMerge(classes.filter(Boolean).join(' '))
}
