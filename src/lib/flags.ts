/**
 * Feature flags (FINAL_PLAN FP-2). Set in the environment; read on the server
 * and inlined into client bundles at build time (NEXT_PUBLIC_*).
 *   social: feed, posts, follows, direct messages (Stage 2). Off by default.
 */
export const flags = {
  social: process.env.NEXT_PUBLIC_FEATURE_SOCIAL === 'true',
} as const
