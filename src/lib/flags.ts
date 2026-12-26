/**
 * Feature flags (FINAL_PLAN FP-2). Set in the environment; read on the server
 * and inlined into client bundles at build time (NEXT_PUBLIC_*).
 *   social: feed, posts, follows, direct messages (Stage 2). Off by default.
 *   codeLogin: "Email me a code" sign-in. Needs custom SMTP + the Magic Link
 *     template with {{ .Token }} on hosted projects. Off by default.
 *   googleLogin: "Continue with Google". Needs the Google provider switched on in
 *     Supabase (Authentication → Sign In / Providers). Off by default.
 */
export const flags = {
  social: process.env.NEXT_PUBLIC_FEATURE_SOCIAL === 'true',
  codeLogin: process.env.NEXT_PUBLIC_FEATURE_CODE_LOGIN === 'true',
  googleLogin: process.env.NEXT_PUBLIC_FEATURE_GOOGLE_LOGIN === 'true',
} as const
