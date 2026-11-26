import { z } from 'zod'

/**
 * Public environment, validated once at startup.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ message: 'NEXT_PUBLIC_SUPABASE_URL must be a URL' }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string({ message: 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required' })
    .min(20, 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY looks too short'),
  NEXT_PUBLIC_SITE_URL: z.url().default('http://localhost:3000'),
})

export type PublicEnv = z.infer<typeof publicEnvSchema>

export function parsePublicEnv(input: Record<string, string | undefined>): PublicEnv {
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: input.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: input.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: input.NEXT_PUBLIC_SITE_URL || undefined,
  })
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  - ${i.message}`).join('\n')
    throw new Error(`Invalid environment configuration (see .env.example):\n${problems}`)
  }
  return result.data
}
