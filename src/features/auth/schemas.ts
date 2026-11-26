import { z } from 'zod'

export const emailSchema = z
  .string({ message: 'Enter your email address.' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: 'Enter a valid email address.' }).max(254, 'That email address is too long.'))

/** bcrypt (used by Supabase Auth) ignores bytes after 72, so cap there. */
export const newPasswordSchema = z
  .string({ message: 'Choose a password.' })
  .min(8, 'Use at least 8 characters.')
  .max(72, 'Use at most 72 characters.')

export const signUpSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
})

export const logInSchema = z.object({
  email: emailSchema,
  password: z.string({ message: 'Enter your password.' }).min(1, 'Enter your password.').max(72),
  next: z.string().optional(),
})

export const forgotPasswordSchema = z.object({ email: emailSchema })

export const resetPasswordSchema = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'Passwords don’t match.', path: ['confirm'] })

/** FormData → plain object of string fields (files and repeated keys ignored). */
export function formFields(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of formData.entries()) {
    if (typeof value === 'string' && !(key in out)) out[key] = value
  }
  return out
}
