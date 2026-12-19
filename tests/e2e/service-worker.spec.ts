import { expect, test, type Page } from '@playwright/test'

/** Load the site and wait until the service worker controls the page. */
async function withServiceWorker(page: Page) {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) =>
        navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }),
      )
    }
  })
}

const isNavigation = (url: string) => new URL(url).pathname === '/discover'

test('service worker: one failed page load is retried, not shown as offline', async ({ page, context }) => {
  await withServiceWorker(page)
  let failures = 0
  await context.route(
    (url) => isNavigation(url.href),
    async (route) => {
      if (failures++ === 0) return route.abort('connectionreset')
      return route.continue()
    },
  )
  await page.goto('/discover')
  await expect(page.getByRole('heading', { name: 'No connection' })).toHaveCount(0)
  expect(failures).toBe(2)
})

test('service worker: offline page shows when really offline, and Try again recovers', async ({
  page,
  context,
}) => {
  await withServiceWorker(page)
  await context.route(
    (url) => isNavigation(url.href),
    (route) => route.abort('internetdisconnected'),
  )
  await page.goto('/discover')
  await expect(page.getByRole('heading', { name: 'No connection' })).toBeVisible()
  await expect(page).toHaveURL(/\/discover$/)

  await context.unrouteAll()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'No connection' })).toHaveCount(0)
  await expect(page).toHaveURL(/\/discover$/)
})
