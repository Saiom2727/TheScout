import { expect, test } from '@playwright/test'
import {
  acceptDialogs,
  freshPage,
  expectAccessible,
  expectListNotClipped,
  newUser,
  signUp,
  uniqueEmail,
  uniqueHandle,
} from './helpers'

test('onboarding validates handle and age, then creates a multi-role profile', async ({ page }) => {
  await signUp(page, uniqueEmail('onboard'))
  await page.getByLabel('Your name').fill('Olu Onboard')
  await page.getByLabel('Handle').fill('Bad Handle!')
  await page.getByLabel('Date of birth').fill('2020-01-01')
  await page.getByRole('button', { name: 'Let’s go' }).click()
  await expect(page.getByText('3–30 characters', { exact: false })).toBeVisible()

  const handle = uniqueHandle('olu')
  await page.getByLabel('Handle').fill(handle)
  await page.getByRole('button', { name: 'Let’s go' }).click()
  await expect(page.locator('form').getByRole('alert')).toContainText('at least 18')

  await page.getByLabel('Date of birth').fill('1999-09-09')
  await page.getByText('Coach', { exact: true }).click()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Let’s go' }).click()
  await expect(page.getByRole('heading', { name: 'Feed' })).toBeVisible()

  await page.goto(`/u/${handle}`)
  await expect(page.getByRole('heading', { name: 'Olu Onboard' })).toBeVisible()
  await expect(page.getByText('player', { exact: true })).toBeVisible()
  await expect(page.getByText('coach', { exact: true })).toBeVisible()
  await expectAccessible(page)

  await page.getByRole('link', { name: 'Edit profile' }).click()
  await page.getByLabel('Bio').fill('Left-footed, right-minded.')
  await page.getByRole('button', { name: 'Save profile' }).click()
  // Saving goes back to the profile.
  await expect(page).toHaveURL(new RegExp(`/u/${handle}\\?saved=1$`))
  await expect(page.getByRole('status').filter({ hasText: 'Profile saved' })).toBeVisible()
  await expect(page.getByText('Left-footed, right-minded.')).toBeVisible()
})

test('a handle can only be used once', async ({ page, browser }) => {
  const { handle } = await newUser(page, 'First Owner')
  const other = await freshPage(browser)
  await signUp(other, uniqueEmail('second'))
  await other.getByLabel('Your name').fill('Second Person')
  await other.getByLabel('Handle').fill(handle.toUpperCase())
  await other.getByLabel('Date of birth').fill('1990-01-01')
  await other.getByRole('button', { name: 'Let’s go' }).click()
  await expect(other.getByText('That handle is taken.').first()).toBeVisible()
  await other.context().close()
})

test('post, like, comment, edit and delete', async ({ page }) => {
  acceptDialogs(page)
  await newUser(page, 'Poppy Poster')
  const body = `Training at 6 tonight ${Date.now()}`
  await page.getByLabel('New post').fill(body)
  await page.getByRole('button', { name: 'Post', exact: true }).click()
  const post = page.getByRole('article').filter({ hasText: body })
  await expect(post).toBeVisible()

  await post.getByRole('button', { name: /^Like/ }).click()
  await expect(post.getByRole('button', { name: /^Unlike \(1 like\)/ })).toBeVisible()

  await post.getByRole('link', { name: '0 comments' }).click()
  await page.getByLabel('Add a comment').fill('See you there!')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('See you there!')).toBeVisible()
  await expectAccessible(page)

  await page.goto('/')
  await post.getByLabel('Post options').click()
  await post.getByRole('button', { name: 'Edit' }).click()
  await post.getByLabel('Edit post').fill(`${body} (pitch 2)`)
  await post.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText(`${body} (pitch 2)`)).toBeVisible()
  await expect(post.getByText('edited')).toBeVisible()

  await post.getByLabel('Post options').click()
  await post.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText(`${body} (pitch 2)`)).toHaveCount(0)
})

test.fixme('follow, then direct messages arrive live with unread counts', async ({ browser }) => {
  const a = await freshPage(browser)
  const b = await freshPage(browser)
  const { handle: aHandle } = await newUser(a, 'Ada Adult')
  await newUser(b, 'Ben Buddy')

  await b.goto(`/u/${aHandle}`)
  await b.getByRole('button', { name: 'Follow' }).click()
  await expect(b.getByRole('button', { name: 'Following' })).toBeVisible()
  await b.getByRole('button', { name: 'Message' }).click()
  await expect(b).toHaveURL(/\/messages\/[0-9a-f-]{36}$/)
  const url = b.url()
  await b.getByLabel('Message', { exact: true }).fill('Hi Ada!')
  await b.getByRole('button', { name: 'Send' }).click()
  await expect(b.getByText('Hi Ada!')).toBeVisible()

  await a.goto('/messages')
  await expect(a.getByLabel('1 unread').first()).toBeVisible()
  await a.goto(url)
  await expect(a.getByText('Hi Ada!')).toBeVisible()
  await expectAccessible(a)

  // Live: B sends while A has the thread open; no reload on A.
  await b.getByLabel('Message', { exact: true }).fill('Are you playing Sunday?')
  await b.getByRole('button', { name: 'Send' }).click()
  await expect(a.getByText('Are you playing Sunday?')).toBeVisible({ timeout: 10_000 })
  await a.context().close()
  await b.context().close()
})

// Minimum sign-up age is 18 (FP-1), so no minor accounts can be created via the UI.
// The under-18 DM rule is covered by pgTAP (02_competitions_social).
test.skip('adults cannot cold-message under-18s (D-11)', async ({ browser }) => {
  const minor = await freshPage(browser)
  const adult = await freshPage(browser)
  const fifteen = `${new Date().getUTCFullYear() - 15}-01-15`
  const { handle } = await newUser(minor, 'Mia Minor', { dob: fifteen })
  await newUser(adult, 'Stan Stranger')
  await adult.goto(`/u/${handle}`)
  await adult.getByRole('button', { name: 'Message' }).click()
  await expect(adult.getByRole('main').getByRole('alert')).toContainText(
    'only accepts messages from people they follow',
  )
  await minor.context().close()
  await adult.context().close()
})

test('discover finds people and filters by role', async ({ page }) => {
  const { handle } = await newUser(page, 'Dora Discover', { roles: ['Coach'] })
  await page.goto(`/discover?q=${handle}`)
  await expect(page.getByRole('link', { name: /Dora Discover/ })).toBeVisible()
  await page.getByRole('link', { name: 'Coaches' }).click()
  await expect(page.getByRole('link', { name: /Dora Discover/ })).toBeVisible()
  await page.getByRole('link', { name: 'Referees' }).click()
  await expect(page.getByRole('link', { name: /Dora Discover/ })).toHaveCount(0)
  await expectAccessible(page)
})

test('discover search suggests matches while typing', async ({ page }) => {
  const { handle } = await newUser(page, 'Sid Suggest', { roles: ['Coach'] })
  await page.goto('/discover')
  await expect(page.getByRole('link', { name: 'Clubs' })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Search people' }).pressSequentially(handle.slice(0, 8))
  const option = page.getByRole('option', { name: /Sid Suggest/ })
  await expect(option).toBeVisible()
  await expectListNotClipped(page)
  await option.click()
  await expect(page).toHaveURL(new RegExp(`/u/${handle}$`))
})
