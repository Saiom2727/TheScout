import { expect, test } from '@playwright/test'
import { latestEmailTo, logIn, PASSWORD, signUp, uniqueEmail } from './helpers'

test('guest sees the landing page with sign-up call to action', async ({ page }) => {
  const res = await page.goto('/')
  expect(res?.headers()['x-frame-options']).toBe('DENY')
  expect(res?.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
  await expect(page.getByRole('heading', { name: /your career/i })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Create your account' })).toBeVisible()
  await expect(page.getByText(/in development/i)).toHaveCount(0)
  // Hosting needs an account: the link keeps the way back to the form.
  await expect(page.getByRole('link', { name: 'Host a tournament' })).toHaveAttribute(
    'href',
    '/sign-up?next=/tournaments/new',
  )
})

test('sign up → signed in → account → log out', async ({ page }) => {
  const email = uniqueEmail('signup')
  await signUp(page, email)

  await page.goto('/settings')
  await expect(page.getByTestId('account-email')).toHaveText(email)

  await page.getByRole('main').getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByRole('link', { name: 'Create your account' })).toBeVisible()
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/log-in\?next=%2Fsettings$/)
})

test('signing up twice with the same email is refused', async ({ page, browser }) => {
  const email = uniqueEmail('dupe')
  await signUp(page, email)

  const other = await browser.newPage()
  await other.goto('/sign-up')
  await other.getByLabel('Email').fill(email)
  await other.getByLabel('Password').fill(PASSWORD)
  await other.getByRole('button', { name: 'Create account' }).click()
  await expect(other.locator('form').getByRole('alert')).toContainText('already exists')
  await other.close()
})

test('form validation messages are shown next to fields', async ({ page }) => {
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill('not-an-email')
  await page.getByLabel('Password').fill('short')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('Enter a valid email address.')).toBeVisible()
  await expect(page.getByText('Use at least 8 characters.')).toBeVisible()
})

test('protected page → log in → returns to the requested page', async ({ page, context }) => {
  const email = uniqueEmail('login')
  await signUp(page, email)
  await context.clearCookies()

  await page.goto('/settings')
  await expect(page).toHaveURL(/\/log-in\?next=%2Fsettings$/)

  await logIn(page, email, 'wrong-password-123')
  await expect(page.locator('form').getByRole('alert')).toContainText('don’t match')

  await logIn(page, email)
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByTestId('account-email')).toHaveText(email)
})

test('a malicious ?next= cannot redirect off-site after log in', async ({ page, context }) => {
  const email = uniqueEmail('redirect')
  await signUp(page, email)
  await context.clearCookies()

  await page.goto('/log-in?next=//evil.example/steal')
  await logIn(page, email)
  // Lands on our own site (onboarding, as this account has no profile yet).
  await expect(page).toHaveURL(/^http:\/\/localhost:3100\/onboarding/)
})

test('password reset by email', async ({ page, context }) => {
  const email = uniqueEmail('reset')
  await signUp(page, email)
  await context.clearCookies()

  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('status')).toContainText('reset link is on its way')

  const { html } = await latestEmailTo(email)
  const link = html.match(/href="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&')
  expect(link, 'reset email contains a link').toBeTruthy()

  await page.goto(link!)
  await expect(page).toHaveURL(/\/reset-password$/)
  await page.getByLabel('New password', { exact: true }).fill('new-pitch-side-2026')
  await page.getByLabel('Repeat new password').fill('new-pitch-side-2026')
  await page.getByRole('button', { name: 'Save new password' }).click()
  await expect(page.getByText('Your password has been updated.')).toBeVisible()

  await context.clearCookies()
  await page.goto('/log-in')
  await logIn(page, email, 'new-pitch-side-2026')
  await expect(page.getByRole('heading', { name: 'Set up your profile' })).toBeVisible()
})

test('password reset for an unknown email gives the same answer (no account enumeration)', async ({
  page,
}) => {
  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill(uniqueEmail('nobody'))
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('status')).toContainText('If an account exists')
})

test('health endpoint reaches the v2 schema', async ({ request }) => {
  const res = await request.get('/api/health')
  expect(res.status()).toBe(200)
  expect(await res.json()).toMatchObject({ app: 'ok', db: 'ok', schema: { ok: true, schema: 'v2' } })
})

test('unknown pages show the 404 page', async ({ page }) => {
  const res = await page.goto('/no-such-page')
  expect(res?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Off the pitch' })).toBeVisible()
})
