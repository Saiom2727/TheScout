'use client'

import { useTransition } from 'react'
import { Loader2 } from 'lucide-react'

/** Small destructive button that asks before running a server action. */
export default function ConfirmButton({
  action,
  confirm,
  label,
  className = 'btn-ghost hover:!bg-live/10 hover:!text-live',
  children,
}: {
  action: () => Promise<void>
  confirm?: string
  label: string
  className?: string
  children?: React.ReactNode
}) {
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={label}
      className={className}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return
        start(() => action())
      }}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : children ?? label}
    </button>
  )
}
