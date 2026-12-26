import { expect, test } from '@playwright/test'
import { expectAccessible, newUser } from './helpers'

test('privacy policy is public, linked from sign-up and from Settings', async ({ page }) => {
  // Public, no account needed.
  await page.goto('/privacy')
  await expect(page.getByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sign in with Google' })).toBeVisible()
  await expectAccessible(page)

  // Reachable from the sign-up page.
  await page.goto('/sign-up')
  await page.getByRole('link', { name: 'Privacy Policy' }).click()
  await expect(page).toHaveURL(/\/privacy$/)

  // And from Settings once signed in.
  await newUser(page, 'Pria Privacy')
  await page.goto('/settings')
  await page.getByRole('link', { name: 'Privacy policy' }).click()
  await expect(page).toHaveURL(/\/privacy$/)
})
