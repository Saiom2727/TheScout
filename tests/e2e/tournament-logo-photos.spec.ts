import { expect, test } from '@playwright/test'
import { acceptDialogs, newUser, rand } from './helpers'

// 64×40 orange PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAoCAIAAADBrGu+AAAAVklEQVR4nO3PQQkAMAzAwMqe+1XEHscgEAGXuWe+zgsa0IIGtKABLWhACxrQgga0oAEtaEALGtCCBrSgAS1oQAsa0IIGtKABLWhACxrQgga0oAEteGwB/oOm0+4WoXQAAAAASUVORK5CYII=',
  'base64',
)

test('tournament: invite link uses this site’s address, logo upload, behind-the-scenes photos', async ({
  page,
}) => {
  test.setTimeout(120_000)
  acceptDialogs(page)
  await newUser(page, 'Olive Organiser')
  const name = `Logo Cup ${rand()}`
  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(name)
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/manage$/)
  const base = page.url().replace(/\/manage$/, '')

  // The invite link is built from the address the site is served on.
  await page.getByRole('button', { name: 'Create invite link' }).click()
  await expect(page.locator('input[value^="http://localhost:3100/join/"]')).toBeVisible()

  // Logo: upload from the manage page, shown in the tournament header.
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0)
  const editor = page.getByRole('dialog', { name: 'Adjust logo' })
  await expect(async () => {
    await page.getByText('Upload logo').locator('input[type=file]').setInputFiles({
      name: 'cup.png',
      mimeType: 'image/png',
      buffer: PNG,
    })
    await expect(editor).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 20_000 })
  await editor.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Logo updated.' })).toBeVisible()
  await page.goto(base)
  const logo = page.getByRole('img', { name: `${name} logo` }).first()
  await expect(logo).toBeVisible()
  expect(await logo.getAttribute('src')).toMatch(/\/tournament-\d+\.png$/)

  // Photos tab: organisers add behind-the-scenes photos with a caption, then remove one.
  await page.getByRole('link', { name: 'Photos', exact: true }).click()
  const photos = page.getByRole('region', { name: 'Behind the scenes' })
  await expect(photos).toContainText('No photos yet')
  await expect(async () => {
    await photos
      .getByText('Add photos')
      .locator('input[type=file]')
      .setInputFiles([
        { name: 'pitch.png', mimeType: 'image/png', buffer: PNG },
        { name: 'trophy.png', mimeType: 'image/png', buffer: PNG },
      ])
    await expect(page.getByRole('dialog', { name: 'Add 2 photos' })).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 20_000 })
  const staging = page.getByRole('dialog', { name: 'Add 2 photos' })
  await staging.getByLabel('Caption (optional)').first().fill('Setting up the pitch')
  await staging.getByRole('button', { name: 'Post 2 photos' }).click()
  await expect(staging).toBeHidden()
  await expect(photos.getByRole('status')).toHaveText('2 photos added.')
  const tiles = photos.getByRole('button', { name: /^Open photo/ })
  await expect(tiles).toHaveCount(2)

  await photos.getByRole('button', { name: 'Open photo 1: Setting up the pitch' }).click()
  const viewer = page.getByRole('dialog', { name: 'Photo 1 of 2' })
  await expect(viewer).toContainText('Setting up the pitch')
  await viewer.getByRole('button', { name: 'Remove' }).click()
  await expect(photos.getByRole('status')).toHaveText('Photo removed.')
  await expect(tiles).toHaveCount(1)

  // Anyone can view the album; only staff see the add button.
  const guest = await page.context().browser()!.newPage()
  await guest.goto(`${base}/photos`)
  const guestPhotos = guest.getByRole('region', { name: 'Behind the scenes' })
  await expect(guestPhotos.getByRole('button', { name: /^Open photo/ })).toHaveCount(1)
  await expect(guestPhotos.getByText('Add photos')).toHaveCount(0)
  await guest.close()
})
