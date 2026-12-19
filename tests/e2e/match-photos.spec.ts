import { expect, test, type Page } from '@playwright/test'
import { acceptDialogs, expectAccessible, freshPage, newUser, rand } from './helpers'

// 64×40 orange PNG (non-square: the grid crops it, the viewer doesn't).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAoCAIAAADBrGu+AAAAVklEQVR4nO3PQQkAMAzAwMqe+1XEHscgEAGXuWe+zgsa0IIGtKABLWhACxrQgga0oAEtaEALGtCCBrSgAS1oQAsa0IIGtKABLWhACxrQgga0oAEteGwB/oOm0+4WoXQAAAAASUVORK5CYII=',
  'base64',
)

async function createTeam(page: Page, name: string) {
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(name)
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
  return page.url().match(/\/teams\/([a-z0-9-]+)\/manage$/)![1]!
}

test('match photos: an admin adds photos with captions, views and removes one; others can only view', async ({
  browser,
}) => {
  const admin = await freshPage(browser)
  acceptDialogs(admin)
  await newUser(admin, 'Paula Photos')
  await createTeam(admin, `Shooters ${rand()}`)
  const awaySlug = await createTeam(admin, `Snappers ${rand()}`)

  await admin.goto('/friendlies/new')
  await admin.getByLabel('Opponent team').fill(awaySlug)
  await admin.getByLabel('Your goals').fill('1')
  await admin.getByLabel('Their goals').fill('1')
  await admin.getByRole('button', { name: 'Log result' }).click()
  await expect(admin).toHaveURL(/\/matches\/[0-9a-f-]+$/)
  const matchUrl = admin.url()

  // Pick two photos, caption the first, post both.
  const photos = admin.getByRole('region', { name: 'Photos' })
  await expect(photos).toContainText('No photos yet')
  await photos
    .getByText('Add photos')
    .locator('input[type=file]')
    .setInputFiles([
      { name: 'kickoff.png', mimeType: 'image/png', buffer: PNG },
      { name: 'celebration.png', mimeType: 'image/png', buffer: PNG },
    ])
  const staging = admin.getByRole('dialog', { name: 'Add 2 photos' })
  await expect(staging).toBeVisible()
  await staging.getByLabel('Caption (optional)').first().fill('Kick-off')
  await staging.getByRole('button', { name: 'Post 2 photos' }).click()
  await expect(staging).toBeHidden()
  await expect(photos.getByRole('status')).toHaveText('2 photos added.')
  const tiles = photos.getByRole('button', { name: /^Open photo/ })
  await expect(tiles).toHaveCount(2)
  await expectAccessible(admin)

  // The viewer: caption, full-size image, next/previous.
  await photos.getByRole('button', { name: 'Open photo 1: Kick-off' }).click()
  const viewer = admin.getByRole('dialog', { name: 'Photo 1 of 2' })
  await expect(viewer).toBeVisible()
  await expect(viewer).toContainText('Kick-off')
  await expect(viewer).toContainText('Paula Photos')
  const full = viewer.getByRole('img', { name: 'Kick-off' })
  await expect(full).toBeVisible()
  expect(await full.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(64)
  await admin.keyboard.press('ArrowRight')
  await expect(admin.getByRole('dialog', { name: 'Photo 2 of 2' })).toBeVisible()

  // Remove the second one.
  await admin.getByRole('dialog', { name: 'Photo 2 of 2' }).getByRole('button', { name: 'Remove' }).click()
  await expect(photos.getByRole('status')).toHaveText('Photo removed.')
  await expect(tiles).toHaveCount(1)

  // Someone with no part in the match sees the album but can't add or remove.
  const fan = await freshPage(browser)
  await newUser(fan, 'Fiona Fan')
  await fan.goto(matchUrl)
  const fanPhotos = fan.getByRole('region', { name: 'Photos' })
  await expect(fanPhotos.getByRole('button', { name: /^Open photo/ })).toHaveCount(1)
  await expect(fanPhotos.getByText('Add photos')).toHaveCount(0)
  await fanPhotos.getByRole('button', { name: 'Open photo 1: Kick-off' }).click()
  const fanViewer = fan.getByRole('dialog', { name: 'Photo 1 of 1' })
  await expect(fanViewer).toBeVisible()
  await expect(fanViewer.getByRole('button', { name: 'Remove' })).toHaveCount(0)
})
