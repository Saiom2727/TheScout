'use client'

import { useEffect, useRef, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { cx } from '@/ui/cx'
import { applyChoice, readChoice, systemPrefersDark, type ThemeChoice } from './theme'

const OPTIONS = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
] as const

/** The saved theme choice; while on "System", follows the device switching light/dark. */
function useThemeChoice() {
  const [choice, setChoice] = useState<ThemeChoice>('system')
  useEffect(() => {
    // localStorage is only readable in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(readChoice())
  }, [])
  useEffect(() => {
    if (choice !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => document.documentElement.classList.toggle('dark', systemPrefersDark())
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [choice])
  const choose = (c: ThemeChoice) => {
    applyChoice(c)
    setChoice(c)
  }
  return [choice, choose] as const
}

/** Settings page: Light / Dark / System as three big options. */
export function ThemeSettings() {
  const [choice, choose] = useThemeChoice()
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={choice === value}
          onClick={() => choose(value)}
          className={cx(
            'flex flex-col items-center gap-2 rounded-2xl px-3 py-4 text-sm font-bold ring-2 transition-colors',
            choice === value ? 'bg-ink/5 ring-ink' : 'ring-ink/10 hover:ring-ink/30',
          )}
        >
          <Icon className="size-6" aria-hidden />
          {label}
        </button>
      ))}
    </div>
  )
}

/** Header control (signed-out visitors): Light / Dark / System. */
export function ThemeMenu() {
  const [choice, choose] = useThemeChoice()
  const ref = useRef<HTMLDetailsElement>(null)

  // Close on outside click / Escape.
  useEffect(() => {
    const close = (e: Event) => {
      const d = ref.current
      if (!d?.open) return
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !d.contains(e.target as Node)) d.open = false
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [])

  const current = OPTIONS.find((o) => o.value === choice)!
  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={`Theme: ${current.label}`}
        className="grid size-9 cursor-pointer list-none place-items-center rounded-full text-ink/70 hover:bg-ink/5 hover:text-ink [&::-webkit-details-marker]:hidden"
      >
        <Sun className="size-5 dark:hidden" aria-hidden />
        <Moon className="hidden size-5 dark:block" aria-hidden />
      </summary>
      <div
        role="radiogroup"
        aria-label="Theme"
        className="absolute right-0 top-11 z-50 flex w-40 flex-col gap-1 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-ink/10"
      >
        {OPTIONS.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={choice === value}
            onClick={() => {
              choose(value)
              if (ref.current) ref.current.open = false
            }}
            className={cx(
              'flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold',
              choice === value ? 'bg-ink/10 text-ink' : 'text-ink/75 hover:bg-ink/5',
            )}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>
    </details>
  )
}
