import { expect, test, type Page } from '@playwright/test'
import { acceptDialogs, expectAccessible, newUser, rand } from './helpers'

/** The poster was really drawn: a full-size PNG comes out of Download. */
async function downloadsPoster(page: Page, file: RegExp, noun = 'Match poster') {
  await expect(page.getByRole('img', { name: `${noun} preview` })).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PNG' }).click()
  const d = await download
  expect(d.suggestedFilename()).toMatch(file)
  const { readFile } = await import('node:fs/promises')
  const png = await readFile(await d.path())
  return { w: png.readUInt32BE(16), h: png.readUInt32BE(20) }
}

async function enterNewTeam(page: Page, name: string) {
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Enter team' }) })
  const newTab = form.getByRole('radio', { name: 'New team' })
  if (await newTab.isVisible()) await newTab.click()
  await form.getByLabel('Team name').fill(name)
  await form.getByRole('button', { name: 'Enter team' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
}

test('a scheduled tournament match has a match poster until it is played', async ({ page }) => {
  test.setTimeout(90_000)
  acceptDialogs(page)
  await newUser(page, 'Posy Poster')
  const home = `Rovers ${rand()}`
  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(`Poster Cup ${rand()}`)
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/manage$/)
  for (const name of [home, `Albion ${rand()}`]) {
    await enterNewTeam(page, name)
  }
  await page.getByRole('button', { name: 'Generate fixtures' }).click()
  await expect(page.getByRole('button', { name: 'Generate fixtures' })).toHaveCount(0)
  await page
    .getByRole('link', { name: new RegExp(home) })
    .first()
    .click()
  await expect(page).toHaveURL(/\/matches\/[0-9a-f-]{36}$/)
  const matchUrl = page.url()

  await page.getByRole('link', { name: 'Create match poster' }).click()
  await expect(page.getByRole('heading', { name: 'Match poster' })).toBeVisible()
  expect(await downloadsPoster(page, /^scout-matchday-.*-story\.png$/)).toEqual({ w: 1080, h: 1920 })
  await expectAccessible(page)

  await page.goto(matchUrl)
  await page.getByRole('button', { name: 'Live', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Create match poster' })).toHaveCount(0)
})

test('a friendly poster needs no saved match', async ({ page }) => {
  await newUser(page, 'Fran Friendly')
  const team = `Harbour ${rand()}`
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(team)
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page).toHaveURL(/\/manage$/)

  await page.getByRole('link', { name: 'Make a match poster' }).click()
  await expect(page).toHaveURL(/\/friendlies\/poster/)
  await expectAccessible(page)
  await page.getByLabel('Date').fill('2027-10-10')
  await page.getByRole('button', { name: 'Make poster' }).click()
  await expect(page.getByText('Enter an opponent.')).toBeVisible()
  await page.getByLabel('Opponent').fill('Sunday Ballers')
  await page.getByLabel('Kick-off').fill('20:00')
  await page.getByLabel('Venue (optional)').fill('Gachibowli turf')
  await page.getByRole('button', { name: 'Make poster' }).click()

  await expect(page.getByText(`${team} v Sunday Ballers`)).toBeVisible()
  await page.getByRole('button', { name: 'Feed 4:5' }).click()
  await expect
    .poll(async () => downloadsPoster(page, /-feed\.png$/), { timeout: 15_000 })
    .toEqual({ w: 1080, h: 1350 })
})

test('a tournament has a match day card for its fixtures', async ({ page }) => {
  test.setTimeout(120_000)
  acceptDialogs(page)
  await newUser(page, 'Mia Matchday')
  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(`Matchday Cup ${rand()}`)
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/manage$/)
  await expect(page.getByRole('link', { name: 'Create match day card' })).toHaveCount(0)
  // Five teams play ten matches: one story card's worth is 8, so the day is split in two.
  for (const name of ['Rovers', 'Albion', 'United', 'Harbour', 'Wanderers']) {
    await enterNewTeam(page, `${name} ${rand()}`)
  }
  await page.getByRole('button', { name: 'Generate fixtures' }).click()
  await expect(page.getByRole('button', { name: 'Generate fixtures' })).toHaveCount(0)

  await page.getByRole('link', { name: 'Create match day card' }).click()
  await expect(page.getByRole('heading', { name: 'Match day card' })).toBeVisible()
  expect(await downloadsPoster(page, /^scout-.*-tbc-1-story\.png$/, 'Match day card')).toEqual({
    w: 1080,
    h: 1920,
  })
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Feed 4:5' }).click()
  await page.getByRole('button', { name: 'Card 2' }).click()
  await expect
    .poll(async () => downloadsPoster(page, /-tbc-2-feed\.png$/, 'Match day card'), { timeout: 15_000 })
    .toEqual({ w: 1080, h: 1350 })
})
