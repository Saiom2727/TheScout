import { expect, test } from '@playwright/test'
import { expectAccessible } from './helpers'

test('log-in and sign-up offer Continue with Google; it starts the Google flow, and a cancelled return explains itself', async ({
  page,
}) => {
  await page.goto('/log-in')
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible()
  await expectAccessible(page)

  await page.goto('/sign-up')
  const google = page.getByRole('button', { name: 'Continue with Google' })
  await expect(google).toBeVisible()
  // Clicking sends the browser to Supabase's Google sign-in address, carrying the way back to us.
  await google.click()
  await page.waitForURL(/\/auth\/v1\/authorize\?provider=google/)
  const url = new URL(page.url())
  expect(url.searchParams.get('redirect_to')).toContain('/auth/confirm?next=')
  expect(url.searchParams.get('code_challenge')).toBeTruthy() // PKCE

  // Coming back from Google with an error (e.g. cancelled) lands on log-in with an explanation.
  await page.goto('/auth/confirm?error=access_denied&error_description=cancelled')
  await expect(page).toHaveURL(/\/log-in\?error=oauth/)
  await expect(page.getByText('Google sign-in was cancelled')).toBeVisible()
})
