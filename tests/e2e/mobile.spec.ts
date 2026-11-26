import { expect, test } from '@playwright/test'

test('mobile shows the bottom tab bar instead of the desktop nav', async ({ page }) => {
  await page.goto('/')
  // The desktop nav is display:none on small screens, so only the tab bar is exposed.
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav).toHaveCount(1)
  await expect(nav.getByRole('link', { name: 'Log in' })).toBeVisible()

  const box = await nav.boundingBox()
  const viewport = page.viewportSize()!
  expect(Math.round(box!.y + box!.height)).toBe(viewport.height) // pinned to the bottom

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})
