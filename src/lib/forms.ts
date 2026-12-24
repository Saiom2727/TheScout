import { z } from 'zod'
import { fail, type ActionResult } from './result'

/** FormData → plain object of string fields (files and repeated keys ignored). */
export function formFields(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of formData.entries()) {
    if (typeof value === 'string' && !(key in out)) out[key] = value
  }
  return out
}

/** All string values for a repeated key (e.g. checkboxes). */
export function formList(formData: FormData, key: string): string[] {
  return formData.getAll(key).filter((v): v is string => typeof v === 'string')
}

export function invalid(error: z.ZodError): ActionResult<never> {
  return fail('Check the highlighted fields.', z.flattenError(error).fieldErrors)
}

/** Optional trimmed text: '' → undefined. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : undefined))

/**
 * Optional whole number from a form field: '' → undefined. (z.coerce alone
 * turns '' into 0, which saved blank minutes as 0′ and blank shoot-outs as 0–0.)
 */
export const optionalInt = (min: number, max: number) =>
  z
    .union([
      z.literal('').transform(() => undefined),
      z.coerce.number().int(`Enter a whole number.`).min(min, `${min}–${max}`).max(max, `${min}–${max}`),
    ])
    .optional()

export const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Pick a colour.')
  .default('#0c0d10')

export const handleSchema = z
  .string({ message: 'Choose a handle.' })
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9_][a-z0-9_.]{1,28}[a-z0-9_]$/,
    '3–30 characters: letters, numbers, _ and . (not at the ends).',
  )
  .refine((h) => !h.includes('..'), 'No double dots.')

/** Postgres/PostgREST error → message safe to show. */
type DbError = { code?: string; message: string }

// Our RPCs raise these codes with messages written for users.
const USER_FACING_CODES = new Set(['P0001', 'P0002', '22023', '28000', '23514'])

// Postgres uses 23514 for its own CHECK failures too; that text names tables and constraints.
const RAW_CHECK_FAILURE = /violates check constraint/i

export function dbErrorMessage(error: DbError): string {
  if (error.code === '23514' && RAW_CHECK_FAILURE.test(error.message))
    return 'Some of those details aren’t valid. Check them and try again.'
  if (error.code && USER_FACING_CODES.has(error.code)) return error.message
  if (error.code === '23505')
    return /taken|handle|already/i.test(error.message) ? error.message : 'That already exists.'
  if (error.code === '42501')
    return /not allowed|can.t|^only /i.test(error.message) && error.message.length < 120
      ? error.message
      : 'You don’t have permission to do that.'
  return 'Something went wrong. Please try again.'
}
