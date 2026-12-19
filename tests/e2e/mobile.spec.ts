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

test('installed iPhone app: tab bar clears the home indicator, header clears the status bar', async ({
  page,
}) => {
  // Without viewport-fit=cover, iOS reports every safe-area inset as 0.
  await page.goto('/')
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/)

  // Fake an iPhone's insets (status bar 47px, home indicator 34px) through DevTools.
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } })
  await page.reload()

  const viewport = page.viewportSize()!
  const nav = page.getByRole('navigation', { name: 'Main' })
  const navBox = (await nav.boundingBox())!
  expect(Math.round(navBox.y + navBox.height)).toBe(viewport.height) // background still reaches the edge
  const link = (await nav.getByRole('link', { name: 'Log in' }).boundingBox())!
  expect(link.y + link.height).toBeLessThanOrEqual(viewport.height - 34) // links above the home indicator

  const logo = (await page.getByRole('banner').getByRole('link').first().boundingBox())!
  expect(logo.y).toBeGreaterThanOrEqual(47) // below the status bar
})
