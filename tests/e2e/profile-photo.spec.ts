import { expect, test } from '@playwright/test'
import { newUser } from './helpers'

// 64×40 orange PNG (non-square, to exercise the crop).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAoCAIAAADBrGu+AAAAVklEQVR4nO3PQQkAMAzAwMqe+1XEHscgEAGXuWe+zgsa0IIGtKABLWhACxrQgga0oAEtaEALGtCCBrSgAS1oQAsa0IIGtKABLWhACxrQgga0oAEteGwB/oOm0+4WoXQAAAAASUVORK5CYII=',
  'base64',
)

test('profile photo: upload, shown on profile and in the header, then removed', async ({ page }) => {
  const { handle } = await newUser(page, 'Pat Photo')
  await page.goto('/settings/profile')
  await page.getByText('Upload photo').locator('input[type=file]').setInputFiles({
    name: 'me.png',
    mimeType: 'image/png',
    buffer: PNG,
  })
  // The crop editor opens; zoom in a little and save.
  const editor = page.getByRole('dialog', { name: 'Adjust photo' })
  await expect(editor).toBeVisible()
  await editor.getByRole('button', { name: 'Zoom in' }).click()
  // The slider used to crash the app (event read after React released it).
  const slider = editor.getByRole('slider', { name: 'Zoom' })
  await slider.fill('0.5')
  await slider.press('ArrowRight')
  await expect(editor).toBeVisible()
  await editor.getByRole('button', { name: 'Save' }).click()
  await expect(editor).toBeHidden()
  await expect(page.getByRole('status')).toHaveText('Photo updated.')

  // "Adjust" reopens the editor on the saved photo; cancelling changes nothing.
  await page.getByRole('button', { name: 'Adjust' }).click()
  await expect(editor).toBeVisible()
  await expect(editor.locator('img')).toBeVisible()
  await editor.getByRole('button', { name: 'Cancel' }).click()
  await expect(editor).toBeHidden()

  await page.goto(`/u/${handle}`)
  const img = page.locator('header img[src*="/v2-avatars/"]').first()
  await expect(img).toBeVisible()
  expect(await img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(512)
  await page.screenshot({ path: 'test-results/profile-banner.png' })

  await page.goto('/settings/profile')
  await page.getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByRole('status')).toHaveText('Photo removed.')
  await page.goto(`/u/${handle}`)
  await expect(page.locator('img[src*="/v2-avatars/"]')).toHaveCount(0)
})
