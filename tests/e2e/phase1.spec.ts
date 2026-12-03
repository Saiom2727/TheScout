import { expect, test } from '@playwright/test'
import { acceptDialogs, expectAccessible, latestEmailTo, newUser, rand, uniqueEmail } from './helpers'

test('sign in with a 6-digit email code (new account)', async ({ page }) => {
  const email = uniqueEmail('otp')
  await page.goto('/log-in')
  await page.getByRole('link', { name: 'Email me a code' }).click()
  await expect(page).toHaveURL(/\/log-in\/code$/)
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByText(`We emailed a 6-digit code to ${email}.`)).toBeVisible()
  const { html } = await latestEmailTo(email)
  const code = html.match(/\b(\d{6})\b/)?.[1]
  expect(code, 'email contains a 6-digit code').toBeTruthy()
  await page.getByLabel('Code').fill('000000')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('Wrong or expired code.')).toBeVisible()
  await page.getByLabel('Code').fill(code!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Set up your profile' })).toBeVisible()
})

test('knockout: draw a 3-team bracket, finish the semi, the final appears; share card renders', async ({
  page,
}) => {
  test.setTimeout(120_000)
  acceptDialogs(page)
  await newUser(page, 'Kara Knockout')
  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(`Cup ${rand()}`)
  await page.getByText('Knockout', { exact: true }).click()
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/manage$/)
  const base = page.url().replace(/\/manage$/, '')
  for (const name of [`Alpha ${rand()}`, `Bravo ${rand()}`, `Charlie ${rand()}`]) {
    const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Enter team' }) })
    const newTab = form.getByRole('radio', { name: 'New team' })
    if (await newTab.isVisible()) await newTab.click()
    await form.getByLabel('Team name').fill(name)
    await form.getByRole('button', { name: 'Enter team' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
  }
  await page.getByRole('button', { name: 'Draw bracket (random)' }).click()
  // Wait for the draw to land (the button's label changes while pending, so don't wait on it).
  await expect(page.getByRole('link', { name: /Semi-final/ }).first()).toBeVisible()
  await page.goto(`${base}/bracket`)
  await expect(page.getByRole('region', { name: 'Semi-finals' }).getByText('Bye')).toBeVisible()
  await expectAccessible(page)

  // Score the only semi-final 1–0 and finish it.
  await page.getByRole('region', { name: 'Semi-finals' }).getByRole('link').first().click()
  await page.getByRole('button', { name: 'Live', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Live', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page
    .getByRole('button', { name: /^Add a goal to/ })
    .first()
    .click()
  await expect(page.getByLabel('Score 1 to 0')).toBeVisible()
  await page.getByRole('button', { name: 'Full time' }).click()
  await expect(page.getByRole('link', { name: 'Create share card' })).toBeVisible()

  // Share card: exact export sizes.
  await page.getByRole('link', { name: 'Create share card' }).click()
  const canvas = page.getByRole('img', { name: 'Share card preview' })
  await expect
    .poll(() => canvas.evaluate((c: HTMLCanvasElement) => `${c.width}x${c.height}`))
    .toBe('1080x1920')
  await page.getByRole('button', { name: 'Feed 4:5' }).click()
  await expect
    .poll(() => canvas.evaluate((c: HTMLCanvasElement) => `${c.width}x${c.height}`))
    .toBe('1080x1350')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PNG' }).click()
  expect((await download).suggestedFilename()).toMatch(/\.png$/)

  await page.goto(`${base}/bracket`)
  await expect(page.getByRole('region', { name: 'Final', exact: true }).getByRole('link')).toHaveCount(1)
})

test('PWA basics: manifest, icons, service worker, offline page', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({ name: 'The Scout', display: 'standalone' })
  const icon = await request.get('/icons/192')
  expect(icon.headers()['content-type']).toContain('image/png')
  expect((await request.get('/sw.js')).status()).toBe(200)
  expect((await request.get('/offline')).status()).toBe(200)
})

test('groups: a team needs a group, and the organiser can move it', async ({ page }) => {
  await newUser(page, 'Gina Groups')
  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(`League ${rand()}`)
  await page.getByText('Groups', { exact: true }).click()
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/manage$/)
  const base = page.url().replace(/\/manage$/, '')
  const name = `Gamma ${rand()}`
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Enter team' }) })
  const newTab = form.getByRole('radio', { name: 'New team' })
  if (await newTab.isVisible()) await newTab.click()
  await form.getByLabel('Team name').fill(name)
  await form.getByLabel('Group').evaluate((el: HTMLInputElement) => el.removeAttribute('required'))
  await form.getByRole('button', { name: 'Enter team' }).click()
  await expect(page.getByText('Pick a group for this team.')).toBeVisible()
  await form.getByLabel('Group').fill('a')
  await form.getByRole('button', { name: 'Enter team' }).click()
  const editor = page.getByLabel(`Group for ${name}`)
  await expect(editor).toHaveValue('A')
  await editor.fill('B')
  await page.getByRole('button', { name: `Save group for ${name}` }).click()
  await expect(page.getByRole('button', { name: `Save group for ${name}` })).toHaveCount(0)
  await page.goto(`${base}/table`)
  await expect(page.getByRole('heading', { name: 'Group B' })).toBeVisible()
})
