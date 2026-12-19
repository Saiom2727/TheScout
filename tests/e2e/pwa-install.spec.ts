import { expect, test } from '@playwright/test'
import { expectAccessible } from './helpers'

const SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; en_US)'

test.describe('iPhone Safari', () => {
  test.use({ userAgent: SAFARI, viewport: { width: 390, height: 844 }, hasTouch: true })

  test('install popup explains Add to Home Screen, and stays dismissed', async ({ page }) => {
    await page.goto('/discover')
    const popup = page.getByRole('dialog', { name: 'Install The Scout' })
    await expect(popup).toContainText('Add The Scout to your Home Screen')
    await popup.getByRole('button', { name: 'Show me how' }).click()
    await expect(popup.getByRole('listitem')).toHaveCount(3)
    await expect(popup).toContainText('Tap the Share button')
    await expect(popup).toContainText('“Add to Home Screen”')
    await page.screenshot({ path: 'test-results/pwa-install-ios.png' })
    await expectAccessible(page)

    await popup.getByRole('button', { name: 'Dismiss' }).click()
    await expect(popup).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Discover' })).toBeVisible()
    await expect(popup).toHaveCount(0)
  })
})

test.describe('Instagram in-app browser on iPhone', () => {
  test.use({ userAgent: INSTAGRAM, viewport: { width: 390, height: 844 }, hasTouch: true })

  test('install popup says to open the page in Safari', async ({ page }) => {
    await page.goto('/discover')
    const popup = page.getByRole('dialog', { name: 'Install The Scout' })
    await expect(popup).toContainText('open this page in Safari first')
    await expect(popup.getByRole('button', { name: 'Show me how' })).toHaveCount(0)
  })
})
