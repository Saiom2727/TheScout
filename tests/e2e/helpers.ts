import { expect, type Page } from '@playwright/test'

export const PASSWORD = 'pitch-side-2026'

export function uniqueEmail(tag: string) {
  return `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`
}

export async function signUp(page: Page, email: string, password = PASSWORD) {
  await page.goto('/sign-up')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('You’re in')).toBeVisible()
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
