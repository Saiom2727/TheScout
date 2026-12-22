'use client'

import { useId, useState } from 'react'
import { cx } from '@/ui/cx'
import { Fabric, PatternLayer } from '@/ui/fabric'
import { ColorPicker } from '@/ui/form'
import { asKit, kitOf, PATTERN_NAMES, PATTERNS, printStyle, type Kit } from '@/ui/kit'
import { Shirt } from '@/ui/shirt'
import { TeamBadge } from '@/ui/team-badge'

/**
 * A team's or tournament's colours and pattern, with a preview: the shirt and
 * badge, or (`banner`) the tournament's banner with that title. Sends
 * primary_color, secondary_color and kit_pattern with the form around it.
 */
export function KitPicker({
  defaults,
  banner,
}: {
  banner?: string
  defaults?: {
    name?: string
    short_name?: string | null
    primary_color: string
    secondary_color: string
    kit_pattern: string
  }
}) {
  const [kit, setKit] = useState<Kit>(() =>
    defaults ? kitOf(defaults) : { ...asKit('#0c0d10'), second: '#ffffff' },
  )
  const id = useId()
  return (
    <>
      {banner ? (
        <Fabric color={kit} className="flex h-28 items-end px-8 pb-4" aria-hidden>
          <span
            className="line-clamp-2 font-display text-2xl font-extrabold leading-tight"
            style={printStyle(kit)}
          >
            {banner}
          </span>
        </Fabric>
      ) : (
        <div className="flex items-center justify-center gap-6 bg-ink/5 px-4 py-4" aria-hidden>
          <Shirt color={kit} number={10} className="w-32" />
          <TeamBadge name={defaults?.name || 'FC'} shortName={defaults?.short_name} color={kit} size="lg" />
        </div>
      )}
      <ColorPicker
        name="primary_color"
        label={banner ? 'Main colour' : 'Team colour'}
        defaultValue={kit.color}
        onChange={(color) => setKit((k) => ({ ...k, color }))}
      />
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-ink/65">Pattern</legend>
        {/* From state, like ColorPicker: React resets the radios after each save. */}
        <input type="hidden" name="kit_pattern" value={kit.pattern} />
        <div className="grid grid-cols-5 gap-x-2 gap-y-3">
          {PATTERN_NAMES.map((pattern) => (
            <label
              key={pattern}
              className="flex min-w-0 cursor-pointer flex-col items-center gap-1 text-center"
            >
              <input
                type="radio"
                name={`${id}pattern`}
                value={pattern}
                checked={kit.pattern === pattern}
                onChange={() => setKit((k) => ({ ...k, pattern }))}
                aria-describedby={id}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className={cx(
                  'relative block aspect-square w-full max-w-14 overflow-hidden ring-1 ring-ink/20 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ink',
                  kit.pattern === pattern && 'outline-2 outline-offset-2 outline-ink',
                )}
                style={{ background: kit.color }}
              >
                <PatternLayer paint={{ ...kit, pattern }} className="inset-0 w-full" />
              </span>
              <span
                className={cx(
                  'text-[11px] leading-tight',
                  kit.pattern === pattern ? 'font-bold' : 'text-ink/65',
                )}
              >
                {PATTERNS[pattern].label}
              </span>
            </label>
          ))}
        </div>
        <p id={id} className="mt-2 text-xs text-ink/65">
          {banner
            ? 'Used on the tournament’s page and card.'
            : 'Used on your shirt, score banners and badge. An uploaded logo replaces the badge.'}
        </p>
      </fieldset>
      {kit.pattern === 'plain' ? (
        <input type="hidden" name="secondary_color" value={kit.second} />
      ) : (
        <ColorPicker
          name="secondary_color"
          label="Second colour"
          defaultValue={kit.second}
          onChange={(second) => setKit((k) => ({ ...k, second }))}
        />
      )}
    </>
  )
}
