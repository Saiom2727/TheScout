import { expect, test, type Page } from '@playwright/test'
import { acceptDialogs, expectAccessible, expectListNotClipped, freshPage, newUser, rand } from './helpers'

async function createTeam(page: Page, name: string) {
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(name)
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
  return page.url().replace(/\/manage$/, '')
}

test('team invite by @handle: live bell, accept from the inbox, joins the roster', async ({ browser }) => {
  const admin = await freshPage(browser)
  const player = await freshPage(browser)
  acceptDialogs(admin)
  await newUser(admin, 'Ivy Inviter')
  const { handle } = await newUser(player, 'Pia Player')
  const team = `Inviters ${rand()}`
  await createTeam(admin, team)

  await player.goto('/')
  await expect(player.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible()

  await admin.getByLabel('Player @handle').fill(`@${handle}`)
  const invite = admin.locator('form').filter({ has: admin.getByRole('button', { name: 'Send invite' }) })
  await invite.getByLabel('Shirt', { exact: true }).fill('7')
  await invite.getByLabel('Position').selectOption('MID')
  await invite.getByLabel('Captain').check()
  await admin.getByRole('button', { name: 'Send invite' }).click()
  await expect(admin.getByText(`Invite sent to @${handle}.`)).toBeVisible()
  await expect(admin.getByRole('list', { name: 'Pending invites' })).toContainText(`@${handle}`)

  // Realtime: the player's bell updates without a reload.
  await expect(player.getByRole('link', { name: 'Notifications, 1 unread' })).toBeVisible({ timeout: 15_000 })
  await player.getByRole('link', { name: /Notifications/ }).click()
  await expect(player.getByText(`invited you to join as player (#7)`)).toBeVisible()
  await expectAccessible(player)
  await player.getByRole('button', { name: 'Accept' }).click()
  await expect(player.getByText('invited you to join as player')).toHaveCount(0)

  await admin.reload()
  // On the roster, with the position and captaincy chosen on the invite.
  await expect(admin.getByText('Pia Player (C)', { exact: true })).toBeVisible()
  await expect(admin.getByText(/^MID · linked to @/)).toBeVisible()
  await expect(admin.getByRole('list', { name: 'Pending invites' })).toHaveCount(0)
})

test('friendly: log → opponent disputes → fix + resubmit → confirmed and locked', async ({ browser }) => {
  const home = await freshPage(browser)
  const away = await freshPage(browser)
  acceptDialogs(home)
  acceptDialogs(away)
  await newUser(home, 'Hana Home')
  await newUser(away, 'Abe Away')
  const homeTeam = `Hosts ${rand()}`
  const awayTeam = `Visitors ${rand()}`
  await createTeam(home, homeTeam)
  await createTeam(away, awayTeam)

  await home.goto('/friendlies/new')
  const slug = await away.url().match(/\/teams\/([a-z0-9-]+)\/manage$/)?.[1]
  await home.getByLabel('Opponent team').fill(slug!)
  await home.getByLabel('Your goals').fill('3')
  await home.getByLabel('Their goals').fill('1')
  await expectAccessible(home)
  await home.getByRole('button', { name: 'Log result' }).click()
  await expect(home).toHaveURL(/\/matches\/[0-9a-f-]+$/)
  const matchUrl = home.url()
  await expect(home.getByLabel('Score 3 to 1')).toBeVisible()
  await expect(home.getByText(/Waiting for .* to confirm/)).toBeVisible()

  await away.goto('/notifications')
  await expect(away.getByRole('link', { name: `${homeTeam} 3–1 ${awayTeam}` })).toBeVisible()
  await away.getByText('Something’s wrong?').click()
  await away.getByLabel('What’s wrong?').fill('It was 2-1')
  await away.getByRole('button', { name: 'Dispute result' }).click()
  await expect(away.getByRole('link', { name: `${homeTeam} 3–1 ${awayTeam}` })).toHaveCount(0)

  await home.goto(matchUrl)
  await expect(home.getByText('“It was 2-1”')).toBeVisible()
  await home
    .getByRole('button', { name: /^Remove a goal from/ })
    .first()
    .click()
  await expect(home.getByLabel('Score 2 to 1')).toBeVisible()
  await home.getByRole('button', { name: 'Resubmit for confirmation' }).click()
  await expect(home.getByText(/Waiting for .* to confirm/)).toBeVisible()

  await away.goto(matchUrl)
  await away.getByRole('button', { name: 'Confirm result' }).click()
  await expect(away.getByText('Confirmed', { exact: true })).toBeVisible()
  await expect(away.getByRole('region', { name: 'Confirm result' })).toHaveCount(0)
})

test('friendly against a name-only opponent stays pending', async ({ page }) => {
  await newUser(page, 'Nia Named')
  await createTeam(page, `Solo ${rand()}`)
  await page.goto('/friendlies/new')
  await page.getByRole('radio', { name: 'Not on The Scout' }).click()
  await page.getByLabel('Opponent name').fill(`Park Legends ${rand()}`)
  await page.getByLabel('Your goals').fill('0')
  await page.getByLabel('Their goals').fill('2')
  await page.getByRole('button', { name: 'Log result' }).click()
  await expect(page.getByLabel('Score 0 to 2')).toBeVisible()
  await expect(page.getByTitle('Recorded, not yet locked or confirmed')).toHaveText('Pending')
})

test('competition invite: organiser invites another club’s team, its admin accepts', async ({ browser }) => {
  const org = await freshPage(browser)
  const club = await freshPage(browser)
  await newUser(org, 'Oli Organiser')
  await newUser(club, 'Cleo Club')
  const teamName = `Guests ${rand()}`
  const teamSlug = (await createTeam(club, teamName)).split('/').pop()!

  await org.goto('/tournaments/new')
  await org.getByLabel('Competition name').fill(`Open ${rand()}`)
  await org.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(org).toHaveURL(/\/manage$/)
  await org.getByLabel('Team on The Scout').fill(teamSlug)
  await org.getByRole('button', { name: 'Invite team' }).click()
  await expect(org.getByRole('list', { name: 'Open team invites' })).toContainText(teamName)

  await club.goto('/notifications')
  await expect(club.getByText(`${teamName} is invited to`)).toBeVisible()
  await club.getByRole('button', { name: 'Accept' }).click()
  await expect(club.getByText(`${teamName} is invited to`)).toHaveCount(0)

  await org.reload()
  await expect(org.getByRole('list', { name: 'Open team invites' })).toHaveCount(0)
  await expect(org.getByRole('listitem').filter({ hasText: teamName })).toBeVisible()
})

test('invite picker suggests a handle typed with its underscore', async ({ browser }) => {
  const admin = await freshPage(browser)
  const player = await freshPage(browser)
  await newUser(admin, 'Una Underscore')
  const { handle } = await newUser(player, 'Pip Picker')
  expect(handle).toContain('_')
  await createTeam(admin, `Pickers ${rand()}`)
  // Up to and just past the underscore, so the match depends on it.
  const typed = handle.slice(0, handle.indexOf('_') + 3)
  await admin.getByLabel('Player @handle').pressSequentially(`@${typed}`)
  await expect(admin.getByRole('option', { name: /Pip Picker/ })).toBeVisible()
})

test('teams page search suggests teams while typing', async ({ page }) => {
  await newUser(page, 'Tia Teams')
  const name = `Suggesters ${rand()}`
  const url = await createTeam(page, name)
  await page.goto('/teams')
  await page.getByRole('combobox', { name: 'Search teams' }).pressSequentially(name.slice(0, 12))
  const option = page.getByRole('option', { name })
  await expect(option).toBeVisible()
  await expectListNotClipped(page)
  await option.click()
  await expect(page).toHaveURL(url)
})

test('tournaments page search: suggestions while typing, Enter filters the list', async ({ page }) => {
  await newUser(page, 'Tom Tourney')
  const name = `Searchable Cup ${rand()}`
  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(name)
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/tournaments\/[a-z0-9-]+\/manage$/)
  const url = page.url().replace(/\/manage$/, '')

  await page.goto('/tournaments')
  const box = page.getByRole('combobox', { name: 'Search tournaments' })
  await box.pressSequentially(name)
  const option = page.getByRole('option', { name: new RegExp(name) })
  await expect(option).toBeVisible()
  await expectListNotClipped(page)
  await box.press('Enter')
  await expect(page).toHaveURL(/\/tournaments\?q=/)
  await expect(page.getByText(`Results for “${name}”`)).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(name) })).toHaveCount(1)

  await box.fill('')
  await box.pressSequentially(name.slice(0, -1))
  await page.getByRole('option', { name: new RegExp(name) }).click()
  await expect(page).toHaveURL(url)
})
