import { describe, expect, it } from 'vitest'
import { cx } from './cx'

describe('cx', () => {
  it('drops falsy values', () => {
    expect(cx('a', false, null, undefined, 'b')).toBe('a b')
  })

  it('lets later Tailwind classes override earlier ones', () => {
    expect(cx('inline-flex', 'hidden sm:inline-flex')).toBe('hidden sm:inline-flex')
    expect(cx('bg-white text-ink', 'bg-transparent text-white')).toBe('bg-transparent text-white')
  })
})
