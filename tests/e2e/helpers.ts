import { expect, type Browser, type Page } from '@playwright/test'

export const PASSWORD = 'pitch-side-2026'

export function uniqueEmail(tag: string) {
  return `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`
}

export async function signUp(page: Page, email: string, password = PASSWORD) {
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  // New accounts go straight to profile setup.
  await expect(page.getByRole('heading', { name: 'Set up your profile' })).toBeVisible()
}

export function uniqueHandle(tag: string) {
  return `${tag}_${Math.random().toString(36).slice(2, 8)}`
}

/** Completes onboarding on the current /onboarding page. Returns the handle. */
export async function onboard(
  page: Page,
  opts: { name: string; handle?: string; dob?: string; roles?: string[] },
) {
  const handle = opts.handle ?? uniqueHandle(opts.name.split(' ')[0]!.toLowerCase())
  await page.getByLabel('Your name').fill(opts.name)
  await page.getByLabel('Handle').fill(handle)
  for (const role of opts.roles ?? []) await page.getByText(role, { exact: true }).click()
  await page.getByLabel('Date of birth').fill(opts.dob ?? '1998-04-12')
  await page.getByRole('button', { name: 'Let’s go' }).click()
  await expect(page.getByRole('heading', { name: 'Feed' })).toBeVisible()
  return handle
}

/** New account, onboarded, signed in. */
export async function newUser(page: Page, name: string, opts: { dob?: string; roles?: string[] } = {}) {
  const email = uniqueEmail(name.split(' ')[0]!.toLowerCase())
  await signUp(page, email)
  const handle = await onboard(page, { name, ...opts })
  return { email, handle }
}

export async function logIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log in' }).click()
}

/** Latest email sent to `to`, from the local Supabase Mailpit inbox. */
export async function latestEmailTo(to: string): Promise<{ html: string; text: string }> {
  const base = process.env.E2E_MAILPIT_URL
  for (let attempt = 0; attempt < 20; attempt++) {
    const res = await fetch(`${base}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)
    const body = (await res.json()) as { messages?: { ID: string }[] }
    const id = body.messages?.[0]?.ID
    if (id) {
      const msg = (await (await fetch(`${base}/api/v1/message/${id}`)).json()) as {
        HTML: string
        Text: string
      }
      return { html: msg.HTML, text: msg.Text }
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`No email arrived for ${to}`)
}

/** Fails on any WCAG 2.2 A/AA violation (PLAT-7). */
export async function expectAccessible(page: Page) {
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(
    violations.flatMap((v) =>
      v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} — ${n.failureSummary?.split('\n').pop()?.trim()}`),
    ),
  ).toEqual([])
}

/** Auto-confirm both browser dialogs and the site's themed confirm dialog. */
export function acceptDialogs(page: Page) {
  page.on('dialog', (d) => void d.accept())
  void page.addLocatorHandler(page.locator('dialog[open] [data-confirm-ok]'), async (ok) => {
    await ok.click()
  })
}

export const rand = () => Math.random().toString(36).slice(2, 6).toUpperCase()

/** A page in its own browser context (separate session; works with axe). */
export async function freshPage(browser: Browser) {
  const context = await browser.newContext()
  return context.newPage()
}

/**
 * The open suggestion list is drawn on top, not cut off by a parent's
 * overflow: the topmost element at the centre of its last row is in the list.
 */
export async function expectListNotClipped(page: Page) {
  const list = page.getByRole('listbox')
  const last = list.locator('li').last()
  await expect(last).toBeVisible()
  const onTop = await last.evaluate((li) => {
    const r = li.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return !!hit && li.closest('[role=listbox]')!.contains(hit)
  })
  expect(onTop, 'last suggestion row is covered or clipped').toBe(true)
}
