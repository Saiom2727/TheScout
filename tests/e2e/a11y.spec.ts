import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { signUp, uniqueEmail } from './helpers'

// WCAG 2.2 A/AA rules (PLAT-7). Fails on any violation.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function expectNoViolations(page: import('@playwright/test').Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  expect(
    violations.flatMap((v) =>
      v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} — ${n.failureSummary?.split('\n').pop()?.trim()}`),
    ),
  ).toEqual([])
}

for (const path of ['/', '/log-in', '/sign-up', '/forgot-password', '/no-such-page']) {
  test(`no accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path)
    await expectNoViolations(page)
  })
}

test('no accessibility violations on sign-up with validation errors', async ({ page }) => {
  await page.goto('/sign-up')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('Enter a valid email address.')).toBeVisible()
  await expectNoViolations(page)
})

test('no accessibility violations on signed-in pages', async ({ page }) => {
  await signUp(page, uniqueEmail('a11y'))
  await expectNoViolations(page)
  await page.goto('/settings')
  await expectNoViolations(page)
})
