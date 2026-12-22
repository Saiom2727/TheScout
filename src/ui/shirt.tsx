import { useId } from 'react'
import { asKit, lettering, PATTERNS, trimOf, type Paint } from './kit'

/** Shirt outline on a 400×440 box, also used by the match posters (features/share/render.ts). */
export const BODY =
  'M158 40C170 62 230 62 242 40L300 60C312 100 296 130 293 160C290 240 294 330 298 410C240 424 160 424 102 410C106 330 110 240 107 160C104 130 88 100 100 60Z'
export const SLEEVE =
  'M102 59C70 72 50 110 22 174C38 190 62 201 84 204C92 186 102 170 108 158C104 130 92 100 102 59Z'
export const CUFF = 'M22 174C38 190 62 201 84 204L89 193C68 189 44 178 28 162Z'
const MIRROR = 'translate(400 0) scale(-1 1)'

/**
 * The back of a team shirt with a name and number. Decorative: always show the
 * same name and number as text beside it. `detail` adds cloth texture and folds
 * for one large shirt; leave it off in grids, where the filters cost too much.
 */
export function Shirt({
  color: paint,
  name = '',
  number,
  detail = false,
  className,
}: {
  color: Paint
  name?: string
  number?: number | null
  detail?: boolean
  className?: string
}) {
  const id = `shirt${useId().replace(/[^a-z0-9]/gi, '')}`
  const url = (part: string) => `url(#${id}${part})`
  const { color, second, pattern } = asKit(paint)
  const trim = trimOf(paint)
  const { color: print, plate } = lettering(paint)
  const digits = number == null ? '' : String(number)
  // Shoulder width is about 185 units; long names shrink to fit it.
  const nameSize = Math.min(31, 185 / (Math.max(name.length, 1) * 0.7))
  const nameWidth = Math.min(185, name.length * (nameSize * 0.66 + (name.length > 9 ? 1 : 3)))
  const numberSize = digits.length > 2 ? 104 : digits.length === 2 ? 152 : 190
  const numberY = digits.length > 1 ? 262 : 288
  const digitsWidth = digits.length * numberSize * 0.6
  return (
    <svg aria-hidden viewBox="0 0 400 440" className={className}>
      <defs>
        <clipPath id={`${id}a`}>
          <path d={BODY} />
          <path d={SLEEVE} />
          <path d={SLEEVE} transform={MIRROR} />
        </clipPath>
        {pattern !== 'plain' && (
          <clipPath id={`${id}b`}>
            <path d={BODY} />
          </clipPath>
        )}
        <linearGradient id={`${id}g`}>
          <stop offset=".04" stopOpacity=".36" />
          <stop offset=".3" stopOpacity=".04" />
          <stop offset=".42" stopColor="#fff" stopOpacity=".16" />
          <stop offset=".62" stopOpacity=".06" />
          <stop offset=".96" stopOpacity=".45" />
        </linearGradient>
        <linearGradient id={`${id}v`} x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".14" />
          <stop offset=".45" stopOpacity="0" />
          <stop offset="1" stopOpacity=".45" />
        </linearGradient>
        {detail && (
          <>
            <filter id={`${id}s`} x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
            {/* Uneven light on cloth, as black at varying opacity so the team colour stays true. */}
            <filter id={`${id}t`} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
              <feTurbulence type="fractalNoise" baseFrequency=".011 .006" numOctaves="3" seed="7" />
              <feDiffuseLighting surfaceScale="26" diffuseConstant="1.15" lightingColor="#fff">
                <feDistantLight azimuth="235" elevation="52" />
              </feDiffuseLighting>
              <feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.5 0 0 0 1.42" />
            </filter>
            <pattern id={`${id}m`} width="5" height="5" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r=".8" fillOpacity=".2" />
            </pattern>
          </>
        )}
      </defs>

      {[undefined, MIRROR].map((transform) => (
        <g key={transform ?? 'left'} transform={transform}>
          <path d={SLEEVE} fill={color} />
          <path d={CUFF} fill={trim} />
        </g>
      ))}
      <path d={BODY} fill={color} />
      {pattern !== 'plain' && (
        <g clipPath={url('b')}>
          {/* The body only (x 100–300, y 40–420); sleeves stay in the main colour. */}
          <path d={PATTERNS[pattern].path} fill={second} transform="translate(100 40) scale(2 3.8)" />
          {plate && name && (
            <rect
              x={200 - nameWidth / 2 - 8}
              y={118 - nameSize * 0.72 - 7}
              width={nameWidth + 16}
              height={nameSize * 0.72 + 14}
              fill={plate}
            />
          )}
          {plate && digits && (
            <rect
              x={200 - digitsWidth / 2 - 10}
              y={numberY - numberSize * 0.73 - 10}
              width={digitsWidth + 20}
              height={numberSize * 0.73 + 20}
              fill={plate}
            />
          )}
        </g>
      )}
      <g fill={print} fontWeight="800" textAnchor="middle" className="font-sans">
        {name && (
          <text x="200" y="118" fontSize={nameSize} letterSpacing={name.length > 9 ? 1 : 3}>
            {name}
          </text>
        )}
        {digits && (
          <text x="200" y={numberY} fontSize={numberSize} letterSpacing="-5">
            {digits}
          </text>
        )}
      </g>
      <path d="M158 40C170 54 230 54 242 40" fill="none" stroke={trim} strokeWidth="11" />

      <g clipPath={url('a')}>
        <rect width="400" height="440" fill={url('g')} />
        <rect width="400" height="440" fill={url('v')} />
        {detail && (
          <>
            <rect width="400" height="440" filter={url('t')} opacity=".2" />
            <rect width="400" height="440" fill={url('m')} />
            <g filter={url('s')} fill="none" strokeLinecap="round">
              <path
                d="M112 168C140 196 150 250 132 330M288 168C262 200 252 246 272 336M104 62C120 92 114 130 109 160M296 62C280 92 286 130 291 160"
                stroke="#000"
                strokeOpacity=".34"
                strokeWidth="11"
              />
              <path
                d="M130 176C158 210 162 262 148 330M270 180C246 214 240 262 254 320M60 110C52 130 44 150 38 170M340 110C348 130 356 150 362 170M130 80C160 98 180 100 196 98"
                stroke="#fff"
                strokeOpacity=".3"
                strokeWidth="8"
              />
              <path
                d="M150 396C190 380 230 392 262 372M76 130C74 150 66 176 60 190M324 130C326 150 334 176 340 190"
                stroke="#000"
                strokeOpacity=".24"
                strokeWidth="9"
              />
            </g>
          </>
        )}
      </g>
      {detail && (
        <g fill="none" stroke="#000">
          <path
            d="M100 60C88 100 104 130 107 160M300 60C312 100 296 130 293 160"
            strokeOpacity=".4"
            strokeWidth="1.6"
          />
          <path d="M103 401C160 414 240 414 297 401" strokeOpacity=".3" strokeWidth="1.4" />
        </g>
      )}
    </svg>
  )
}
