import { expect, test, type Page } from '@playwright/test'
import { freshPage, newUser, rand } from './helpers'

async function createTeam(page: Page, name: string) {
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(name)
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
  return page.url().replace(/\/manage$/, '')
}

async function logFriendlyVsNewcomer(page: Page, opponent: string, mine: number, theirs: number) {
  await page.goto('/friendlies/new')
  await page.getByRole('radio', { name: 'Not on The Scout' }).click()
  await page.getByLabel('Opponent name').fill(opponent)
  await page.getByLabel('Your goals').fill(String(mine))
  await page.getByLabel('Their goals').fill(String(theirs))
  await page.getByRole('button', { name: 'Log result' }).click()
  await expect(page.getByLabel(`Score ${mine} to ${theirs}`)).toBeVisible()
}

/** Fail the test if a native browser dialog ever appears. */
function forbidNativeDialogs(page: Page) {
  page.on('dialog', (d) => {
    void d.dismiss()
    throw new Error(`Native browser dialog shown: ${d.message()}`)
  })
}

test('themed confirm dialog; friendly vs a team not on The Scout needs no confirmation and can be deleted', async ({
  page,
}) => {
  test.setTimeout(90_000)
  forbidNativeDialogs(page)
  await newUser(page, 'Dee Deleter')
  const team = `Deleters ${rand()}`
  const teamUrl = await createTeam(page, team)
  await logFriendlyVsNewcomer(page, `Strangers ${rand()}`, 2, 0)
  const matchUrl = page.url()

  await expect(page.getByText(/isn’t on The Scout, so there’s nobody to confirm/)).toBeVisible()
  await expect(page.getByText(/Waiting for/)).toHaveCount(0)

  // Removing a goal asks in a site-styled dialog; Cancel keeps it.
  await page
    .getByRole('button', { name: /^Remove goal/ })
    .first()
    .click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Remove this goal?')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByLabel('Score 2 to 0')).toBeVisible()
  await page
    .getByRole('button', { name: /^Remove goal/ })
    .first()
    .click()
  await dialog.locator('[data-confirm-ok]').click()
  await expect(page.getByLabel('Score 1 to 0')).toBeVisible()

  // Delete the whole result.
  await page.getByRole('button', { name: 'Delete result' }).click()
  await expect(dialog).toContainText('Delete this friendly result?')
  await dialog.locator('[data-confirm-ok]').click()
  await expect(page).toHaveURL(teamUrl)
  const gone = await page.goto(matchUrl)
  expect(gone?.status()).toBe(404)
})

test('team names are unique; owners can delete a team', async ({ page }) => {
  await newUser(page, 'Nia Names')
  const name = `Unique ${rand()}`
  await createTeam(page, name)
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(`  ${name.toLowerCase()} `)
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page.getByText(/already exists/).first()).toBeVisible()
  await expect(page).toHaveURL(/\/teams\/new$/)

  const url = await createTeam(page, `Short Lived ${rand()}`)
  await page.goto(`${url}/manage`)
  await page.getByRole('button', { name: 'Delete team' }).click()
  await page.getByRole('alertdialog').locator('[data-confirm-ok]').click()
  await expect(page).toHaveURL(/\/teams$/)
  expect((await page.goto(url))?.status()).toBe(404)
})

test('one-day tournament: fixtures spaced every 30 minutes', async ({ page }) => {
  test.setTimeout(90_000)
  await newUser(page, 'Tim Timer')
  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(`Fun Day ${rand()}`)
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/manage$/)
  const base = page.url().replace(/\/manage$/, '')
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Enter team' }) })
  for (const n of ['Ants', 'Bees', 'Cats']) {
    const newTab = form.getByRole('radio', { name: 'New team' })
    if (await newTab.isVisible()) await newTab.click()
    await form.getByLabel('Team name').fill(`${n} ${rand()}`)
    await form.getByRole('button', { name: 'Enter team' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: n })).toBeVisible()
  }
  await page.getByLabel(/First kick-off/).fill('2026-12-12T10:00')
  await page.getByText('Same day (minutes)').click()
  await page.getByLabel('Minutes between kick-offs').fill('30')
  await page.getByRole('button', { name: 'Generate fixtures' }).click()
  await expect(page.getByRole('button', { name: 'Reset unplayed fixtures' })).toBeVisible()

  await page.goto(base)
  const times = await page
    .locator('time[datetime]')
    .evaluateAll((els) => els.map((e) => Date.parse(e.getAttribute('datetime')!)))
  const unique = [...new Set(times)].sort((a, b) => a - b)
  expect(unique).toHaveLength(3)
  expect(unique.slice(1).map((t, i) => (t - unique[i]!) / 60_000)).toEqual([30, 30])
})

test('a visitor asks to join a tournament; the organiser sees the phone number and accepts', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const org = await freshPage(browser)
  const visitor = await freshPage(browser)
  await newUser(org, 'Ola Organiser')
  await org.goto('/tournaments/new')
  await org.getByLabel('Competition name').fill(`Open Cup ${rand()}`)
  await org.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(org).toHaveURL(/\/manage$/)
  const base = new URL(org.url().replace(/\/manage$/, '')).pathname

  await newUser(visitor, 'Vic Visitor')
  await visitor.goto(base)
  await visitor.getByRole('link', { name: 'Ask to join' }).click()
  const teamName = `Visitors ${rand()}`
  await visitor.getByLabel('Team name').fill(teamName)
  await visitor.getByLabel('Phone number').fill('not a phone')
  await visitor.getByRole('button', { name: 'Send request' }).click()
  await expect(visitor.getByText(/Enter a phone number/).first()).toBeVisible()
  await visitor.getByLabel('Phone number').fill('+44 7700 900123')
  await visitor.getByRole('button', { name: 'Send request' }).click()
  await expect(visitor.getByRole('status').filter({ hasText: 'waiting for the organiser' })).toBeVisible()

  await org.goto(`${base}/manage`)
  const requests = org.getByRole('region', { name: /Join requests/ })
  await expect(requests).toContainText(teamName)
  await expect(requests.getByRole('link', { name: '+44 7700 900123' })).toHaveAttribute(
    'href',
    'tel:+447700900123',
  )
  await requests.getByRole('button', { name: 'Accept' }).click()
  await expect(org.getByRole('region', { name: /Join requests/ })).toHaveCount(0)
  await expect(org.getByRole('listitem').filter({ hasText: teamName }).first()).toBeVisible()

  await visitor.goto('/notifications')
  await expect(visitor.getByText(/You’re in!/)).toBeVisible()
})
