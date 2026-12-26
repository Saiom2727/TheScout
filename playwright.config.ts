import { execSync } from 'node:child_process'
import { defineConfig, devices } from '@playwright/test'

/**
 * E2E tests run a production build against the LOCAL Supabase stack
 * (`npm run db:start`), never against the shared demo project.
 */
function localSupabase() {
  const out = execSync('npx supabase status -o env', {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  const vars = Object.fromEntries(
    out
      .split('\n')
      .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter((m): m is RegExpMatchArray => !!m)
      .map((m) => [m[1], m[2]]),
  )
  if (!vars.API_URL || !vars.PUBLISHABLE_KEY) {
    throw new Error('Local Supabase is not running. Start it with `npm run db:start`.')
  }
  return {
    url: vars.API_URL,
    key: vars.PUBLISHABLE_KEY,
    mailpit: vars.MAILPIT_URL ?? 'http://127.0.0.1:54324',
  }
}

const sb = localSupabase()
const PORT = 3100
const baseURL = `http://localhost:${PORT}`
process.env.E2E_MAILPIT_URL = sb.mailpit

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    // Use the installed Google Chrome locally (no browser download needed);
    // CI installs Playwright's Chromium instead.
    ...(process.env.CI ? {} : { channel: 'chrome' }),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      NEXT_DIST_DIR: '.next-e2e',
      NEXT_PUBLIC_FEATURE_CODE_LOGIN: 'true', // local stack has the code template
      NEXT_PUBLIC_FEATURE_GOOGLE_LOGIN: 'true', // button shows; the local stack has no Google provider
      NEXT_PUBLIC_FEATURE_SOCIAL: 'true', // e2e covers the (flagged) social features too
      NEXT_PUBLIC_SUPABASE_URL: sb.url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: sb.key,
      NEXT_PUBLIC_SITE_URL: baseURL,
    },
  },
})
