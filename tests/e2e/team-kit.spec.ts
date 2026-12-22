import { expect, test } from '@playwright/test'
import { newUser, rand } from './helpers'

test('team kit: a manager picks a pattern and second colour, and they stay saved', async ({ page }) => {
  await newUser(page, 'Kit Manager')
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(`Kit FC ${rand()}`)
  await page.getByRole('radio', { name: 'Hoops' }).check({ force: true })
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
  // The pattern chosen while creating the team was kept.
  await expect(page.getByRole('radio', { name: 'Hoops' })).toBeChecked()

  const second = page.getByRole('group', { name: 'Second colour' })
  await page.getByRole('radio', { name: 'Sash' }).check({ force: true })
  await second.getByRole('button', { name: 'Colour #b42318' }).click()
  await page.getByRole('button', { name: 'Save team' }).click()
  await expect(page.getByText('Team saved.')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('radio', { name: 'Sash' })).toBeChecked()
  await expect(second.getByRole('button', { name: 'Colour #b42318' })).toHaveAttribute('aria-pressed', 'true')

  // Plain needs no second colour.
  await page.getByRole('radio', { name: 'Plain' }).check({ force: true })
  await expect(second).toHaveCount(0)
})

test('tournament design: the organiser picks a pattern, and it stays saved', async ({ page }) => {
  await newUser(page, 'Cup Designer')
  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(`Design Cup ${rand()}`)
  await page.getByRole('radio', { name: 'Stripes', exact: true }).check({ force: true })
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/tournaments\/[a-z0-9-]+\/manage$/)
  await expect(page.getByRole('radio', { name: 'Stripes', exact: true })).toBeChecked()

  await page.getByRole('radio', { name: 'Checks' }).check({ force: true })
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText(/saved/i).first()).toBeVisible()
  await page.reload()
  await expect(page.getByRole('radio', { name: 'Checks' })).toBeChecked()
})
