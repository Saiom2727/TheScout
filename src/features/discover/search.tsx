'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { cx } from '@/ui/cx'
import { Avatar } from '@/ui/misc'
import { discoverSuggestions, type DiscoverScope, type DiscoverSuggestion } from './actions'

const NOUN: Record<DiscoverScope, string> = { people: 'people', teams: 'teams', tournaments: 'tournaments' }

/**
 * The Discover search box. Typing shows up to eight matches for the current
 * tab; picking one opens it, and Enter with nothing picked runs the full
 * search (a plain GET of the surrounding form).
 */
export function DiscoverSearch({
  scope,
  defaultValue,
  id = 'discover-q',
  placeholder = `Search ${NOUN[scope]}`,
}: {
  scope: DiscoverScope
  defaultValue: string
  id?: string
  placeholder?: string
}) {
  const router = useRouter()
  const listId = useId()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef(0)
  const [options, setOptions] = useState<DiscoverSuggestion[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState('')
  const [active, setActive] = useState(-1)

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), [])

  const query = (q: string) => {
    if (timer.current) clearTimeout(timer.current)
    const term = q.trim()
    if (!term) {
      latest.current++
      setOptions([])
      setSearched('')
      setOpen(false)
      setLoading(false)
      return
    }
    setLoading(true)
    setOpen(true)
    timer.current = setTimeout(() => {
      const ticket = ++latest.current
      discoverSuggestions(scope, term)
        .then((found) => {
          if (ticket !== latest.current) return // a newer search is on its way
          setOptions(found)
          setSearched(term)
          setActive(-1)
        })
        .catch(() => ticket === latest.current && setOptions([]))
        .finally(() => ticket === latest.current && setLoading(false))
    }, 180)
  }

  const go = (o: DiscoverSuggestion) => {
    setOpen(false)
    router.push(o.href)
  }

  const showList = open && (loading || options.length > 0 || !!searched)
  const activeId = showList && active >= 0 && options[active] ? `${listId}-${active}` : undefined

  return (
    <div className="relative w-full max-w-md">
      <label htmlFor={id} className="sr-only">
        Search {NOUN[scope]}
      </label>
      <input
        id={id}
        name="q"
        defaultValue={defaultValue}
        placeholder={placeholder}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={activeId}
        autoComplete="off"
        spellCheck={false}
        className="theme-follow h-12 w-full rounded-xl bg-white px-4 text-ink outline-none ring-2 ring-transparent placeholder:text-ink/55 focus:ring-volt dark:ring-ink/15 dark:focus:ring-volt"
        onChange={(e) => query(e.currentTarget.value)}
        onFocus={(e) => e.currentTarget.value.trim() && options.length > 0 && setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') return setOpen(false)
          if (!showList || !options.length) return
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((i) => (i + 1) % options.length)
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((i) => (i <= 0 ? options.length - 1 : i - 1))
          } else if (e.key === 'Enter' && active >= 0 && options[active]) {
            e.preventDefault()
            go(options[active])
          }
        }}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`Matching ${NOUN[scope]}`}
          className="theme-follow absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-2xl bg-white p-1 text-ink shadow-xl ring-1 ring-ink/10"
        >
          {options.map((o, i) => (
            <li
              key={o.href}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown, not click: it fires before the input's blur closes the list.
              onMouseDown={(e) => {
                e.preventDefault()
                go(o)
              }}
              onMouseEnter={() => setActive(i)}
              className={cx(
                'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2',
                i === active && 'bg-ink/5',
              )}
            >
              <Avatar name={o.label} color={o.color} src={o.image} size="sm" square={scope !== 'people'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{o.label}</span>
                {o.sub && <span className="block truncate text-xs text-ink/65">{o.sub}</span>}
              </span>
            </li>
          ))}
          {loading && options.length === 0 && (
            <li className="flex items-center gap-2 px-3 py-2 text-sm text-ink/65">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Searching…
            </li>
          )}
          {!loading && options.length === 0 && searched && (
            <li className="px-3 py-2 text-sm text-ink/65">
              No {NOUN[scope]} match “{searched}”.
            </li>
          )}
          {options.length > 0 && (
            <li role="presentation" className="px-3 pb-1 pt-2 text-xs text-ink/55">
              Press Enter to see every match
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
