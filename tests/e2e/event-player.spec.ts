import { expect, test, type Page } from '@playwright/test'
import { newUser, rand } from './helpers'

async function addPlayer(page: Page, name: string, number: number) {
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Add player' }) })
  await form.getByLabel('Full name').fill(name)
  await form.getByLabel('Shirt number').fill(String(number))
  await form.getByRole('button', { name: 'Add player' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
}

test('timeline: tap "Unknown player" to name the scorer, score unchanged', async ({ page }) => {
  await newUser(page, 'Nia Namer')
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(`Namers ${rand()}`)
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page).toHaveURL(/\/manage$/)
  await addPlayer(page, 'Fay Forward', 9)
  await addPlayer(page, 'Gus Gamer', 8)

  await page.goto('/friendlies/new')
  await page.getByRole('radio', { name: 'Not on The Scout' }).click()
  await page.getByLabel('Opponent name').fill(`Park Pals ${rand()}`)
  await page.getByLabel('Your goals').fill('3')
  await page.getByLabel('Their goals').fill('0')
  await page.getByRole('button', { name: 'Log result' }).click()
  await expect(page.getByLabel('Score 3 to 0')).toBeVisible()

  const timeline = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Match events' }) })
  const unknown = timeline.getByRole('button', { name: /Unknown player/ })
  await expect(unknown).toHaveCount(3)

  await unknown.nth(1).click()
  const dialog = page.getByRole('dialog', { name: 'Who scored?' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled()
  await dialog.getByLabel('Player').selectOption({ label: '#9 Fay Forward' })
  await dialog.getByLabel('Assist').selectOption({ label: '#8 Gus Gamer' })
  await page.screenshot({ path: 'test-results/event-player-dialog.png' })
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()

  await expect(timeline.getByText('Fay Forward')).toBeVisible()
  await expect(timeline.getByText('assist Gus Gamer')).toBeVisible()
  await expect(unknown).toHaveCount(2)
  await expect(page.getByLabel('Score 3 to 0')).toBeVisible()

  // Cancel leaves it unknown.
  await unknown.first().click()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(unknown).toHaveCount(2)
})
