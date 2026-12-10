import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { newUser, rand } from './helpers'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  expect(
    violations.flatMap((v) =>
      v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} — ${n.failureSummary?.split('\n').pop()?.trim()}`),
    ),
  ).toEqual([])
}

const isDark = (page: Page) => page.evaluate(() => document.documentElement.classList.contains('dark'))

test.describe('device in dark mode', () => {
  test.use({ colorScheme: 'dark' })

  for (const path of ['/', '/log-in', '/sign-up', '/no-such-page']) {
    test(`dark: no accessibility violations on ${path}`, async ({ page }) => {
      await page.goto(path)
      expect(await isDark(page)).toBe(true)
      await expectNoViolations(page)
    })
  }

  test('dark: signed-in pages pass axe (team, friendly, tournament, profile)', async ({ page }) => {
    test.setTimeout(90_000)
    const { handle } = await newUser(page, 'Dara Dark')
    await expectNoViolations(page)

    await page.goto('/teams/new')
    await expectNoViolations(page)
    await page.getByLabel('Team name').fill(`Night Owls ${rand()}`)
    await page.getByRole('button', { name: /Create team/ }).click()
    await expect(page).toHaveURL(/manage$/)
    await expectNoViolations(page)
    await page.goto(page.url().replace(/\/manage$/, ''))
    await expectNoViolations(page)

    await page.goto('/friendlies/new')
    await page.getByRole('radio', { name: 'Not on The Scout' }).click()
    await page.getByLabel('Opponent name').fill(`Moonlight ${rand()}`)
    await page.getByLabel('Your goals').fill('2')
    await page.getByLabel('Their goals').fill('1')
    await page.getByRole('button', { name: 'Log result' }).click()
    await expect(page.getByLabel('Score 2 to 1')).toBeVisible()
    await expectNoViolations(page)

    await page.goto('/tournaments/new')
    await page.getByLabel('Competition name').fill(`Night Cup ${rand()}`)
    await page.getByRole('button', { name: /Create & add teams/ }).click()
    await expect(page).toHaveURL(/manage$/)
    await expectNoViolations(page)

    await page.goto(`/u/${handle}`)
    await expectNoViolations(page)
    await page.goto('/notifications')
    await expectNoViolations(page)
  })

  test('dark: the themed confirm dialog passes axe', async ({ page }) => {
    await newUser(page, 'Dion Dialog')
    await page.goto('/teams/new')
    await page.getByLabel('Team name').fill(`Dialogs ${rand()}`)
    await page.getByRole('button', { name: /Create team/ }).click()
    await expect(page).toHaveURL(/manage$/)
    await page.getByRole('button', { name: 'Delete team' }).click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await expectNoViolations(page)
  })
})

test('theme menu: choose Dark or Light, kept after reload; System follows the device', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  expect(await isDark(page)).toBe(false)

  await page
    .getByRole('button', { name: /^Theme:/ })
    .or(page.getByLabel(/^Theme:/))
    .first()
    .click()
  await page.getByRole('radio', { name: 'Dark' }).click()
  expect(await isDark(page)).toBe(true)
  await page.reload()
  expect(await isDark(page)).toBe(true)
  await expect(page.getByLabel('Theme: Dark')).toBeVisible()

  await page.getByLabel('Theme: Dark').click()
  await page.getByRole('radio', { name: 'System' }).click()
  expect(await isDark(page)).toBe(false)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => isDark(page)).toBe(true)

  await page.getByLabel('Theme: System').click()
  await page.getByRole('radio', { name: 'Light' }).click()
  await page.reload()
  expect(await isDark(page)).toBe(false) // even though the device is dark
})

test('settings: open from the header gear, switch theme there, log out', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await newUser(page, 'Seth Settings')
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expectNoViolations(page)

  const theme = page.getByRole('radiogroup', { name: 'Theme' })
  await expect(theme.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true')
  await theme.getByRole('radio', { name: 'Dark' }).click()
  expect(await isDark(page)).toBe(true)
  await expectNoViolations(page)
  await page.reload()
  expect(await isDark(page)).toBe(true)
  await expect(theme.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')

  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByRole('link', { name: 'Create your account' })).toBeVisible()
  expect(await isDark(page)).toBe(true) // the choice belongs to the device, not the account
})
