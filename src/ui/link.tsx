'use client'

import Link from 'next/link'
import { useState, type ComponentProps } from 'react'

/**
 * A Link for long lists (cards, rows). Next prefetches every visible Link,
 * which on a list of 40 cards means 40 server requests at once. This one
 * prefetches only when the pointer, finger or keyboard focus reaches it, so
 * the click is still fast without flooding the connection.
 */
export function IntentLink({
  onPointerEnter,
  onTouchStart,
  onFocus,
  ...props
}: Omit<ComponentProps<typeof Link>, 'prefetch'>) {
  const [intent, setIntent] = useState(false)
  return (
    <Link
      {...props}
      prefetch={intent ? null : false}
      onPointerEnter={(e) => {
        setIntent(true)
        onPointerEnter?.(e)
      }}
      onTouchStart={(e) => {
        setIntent(true)
        onTouchStart?.(e)
      }}
      onFocus={(e) => {
        setIntent(true)
        onFocus?.(e)
      }}
    />
  )
}
