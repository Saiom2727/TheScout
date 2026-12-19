import { expect, test } from '@playwright/test'
import { newUser, rand } from './helpers'

// 64×40 orange PNG: non-square, so 'contain' must letterbox it, not crop it,
// and the letterbox takes the background picked in the editor.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAoCAIAAADBrGu+AAAAVklEQVR4nO3PQQkAMAzAwMqe+1XEHscgEAGXuWe+zgsa0IIGtKABLWhACxrQgga0oAEtaEALGtCCBrSgAS1oQAsa0IIGtKABLWhACxrQgga0oAEteGwB/oOm0+4WoXQAAAAASUVORK5CYII=',
  'base64',
)

test('team logo: manager uploads it, it shows on the team page, then is removed', async ({ page }) => {
  await newUser(page, 'Lou Logo')
  const name = `Crest FC ${rand()}`
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(name)
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
  const teamUrl = page.url().replace(/\/manage$/, '')

  // Before a logo: the team page offers the manager a shortcut.
  await page.goto(teamUrl)
  await expect(page.getByRole('link', { name: 'Add logo' })).toBeVisible()

  await page.goto(`${teamUrl}/manage`)
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0)
  // A file picked before the page has hydrated is ignored, so pick again until the editor opens.
  const editor = page.getByRole('dialog', { name: 'Adjust logo' })
  await expect(async () => {
    await page.getByText('Upload logo').locator('input[type=file]').setInputFiles({
      name: 'crest.png',
      mimeType: 'image/png',
      buffer: PNG,
    })
    await expect(editor).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 20_000 })
  await editor.getByText('White', { exact: true }).click()
  await editor.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status')).toHaveText('Logo updated.')

  /** RGBA of the saved logo's top-left pixel. */
  const corner = () =>
    page.evaluate(async () => {
      const src = document.querySelector<HTMLImageElement>('img[src*="/v2-avatars/"], img[src^="blob:"]')!.src
      const bmp = await createImageBitmap(await (await fetch(src)).blob())
      const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d')!
      c.drawImage(bmp, 0, 0)
      return [...c.getImageData(2, 2, 1, 1).data]
    })
  // Untouched, the whole wide logo is kept: the letterbox is the chosen white, not transparent.
  expect(await corner()).toEqual([255, 255, 255, 255])

  // Adjust → zoom in until the logo fills the square → no transparent corner.
  await page.getByRole('button', { name: 'Adjust' }).click()
  await expect(editor.locator('img')).toBeVisible()
  await editor.getByRole('application').focus()
  for (let i = 0; i < 6; i++) await page.keyboard.press('+')
  await editor.getByRole('button', { name: 'Save' }).click()
  await expect(editor).toBeHidden()
  await expect(page.getByRole('status')).toHaveText('Logo updated.')
  const [r, g, b, a] = await corner()
  expect(a).toBe(255)
  expect(r).toBeGreaterThan(200) // orange, not the white letterbox
  expect(b).toBeLessThan(100)
  expect(g).toBeLessThan(200)

  await page.goto(teamUrl)
  const img = page.getByRole('img', { name: `${name} logo` }).first()
  await expect(img).toBeVisible()
  expect(await img.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([512, 512])
  // Saved as a flat PNG tile, which the badge shows edge to edge.
  expect(await img.getAttribute('src')).toMatch(/\/team-\d+\.png$/)
  await expect(page.getByRole('link', { name: 'Add logo' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/team-logo.png' })

  // Shown on the Teams list too.
  await page.goto('/teams')
  await expect(page.getByRole('img', { name: `${name} logo` }).first()).toBeVisible()

  await page.goto(`${teamUrl}/manage`)
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByRole('status')).toHaveText('Logo removed.')
  await page.goto(teamUrl)
  await expect(page.getByRole('img', { name: `${name} logo` })).toHaveCount(0)
})
