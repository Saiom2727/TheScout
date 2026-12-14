import { expect, test, type Page } from '@playwright/test'
import { acceptDialogs, freshPage, newUser, rand } from './helpers'

async function logFriendly(page: Page, opponent: string, ours: number, theirs: number) {
  await page.goto('/friendlies/new')
  await page.getByRole('radio', { name: 'Not on The Scout' }).click()
  await page.getByLabel('Opponent name').fill(opponent)
  await page.getByLabel('Your goals').fill(String(ours))
  await page.getByLabel('Their goals').fill(String(theirs))
  await page.getByRole('button', { name: 'Log result' }).click()
  await expect(page.getByLabel(`Score ${ours} to ${theirs}`)).toBeVisible()
}

test('profile match history: Involved and Team while in squad tabs', async ({ browser }) => {
  test.setTimeout(120_000)
  const admin = await freshPage(browser)
  const player = await freshPage(browser)
  acceptDialogs(admin)
  acceptDialogs(player)
  await newUser(admin, 'Max Manager')
  const { handle } = await newUser(player, 'Hana History')
  const team = `Historians ${rand()}`

  // Admin makes the team and a roster spot; the player claims it.
  await admin.goto('/teams/new')
  await admin.getByLabel('Team name').fill(team)
  await admin.getByRole('button', { name: /Create team/ }).click()
  await expect(admin).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
  const teamUrl = admin.url().replace(/\/manage$/, '')
  const add = admin.locator('form').filter({ has: admin.getByRole('button', { name: 'Add player' }) })
  await add.getByLabel('Full name').fill('Hana History')
  await add.getByLabel('Shirt number').fill('7')
  await add.getByRole('button', { name: 'Add player' }).click()
  await expect(admin.getByRole('listitem').filter({ hasText: 'Hana History' })).toBeVisible()

  await player.goto(teamUrl)
  await player.getByRole('button', { name: 'This is me' }).click()
  await expect(player.getByText('Claim pending')).toBeVisible()
  await admin.reload()
  await admin.getByRole('button', { name: 'Approve' }).click()
  await expect(admin.getByText(`linked to @${handle}`)).toBeVisible()

  // Before any match: both tabs are empty.
  await player.goto(`/u/${handle}`)
  await expect(player.getByText('No goals, assists, cards or awards logged yet')).toBeVisible()

  // Friendly 1: she scores. Friendly 2: no event for her.
  const scored = `Scored On ${rand()}`
  const quiet = `Quiet Game ${rand()}`
  await logFriendly(admin, scored, 2, 0)
  await admin.getByLabel('Player', { exact: true }).selectOption({ label: '#7 Hana History' })
  await admin.getByRole('button', { name: 'Log goal' }).click()
  await expect(admin.getByText(/fills in one of .*1 unknown goal/)).toBeVisible()
  await logFriendly(admin, quiet, 1, 1)

  // Involved (default tab): only the match she scored in, with her part.
  await player.goto(`/u/${handle}`)
  const section = player.locator('section#matches')
  await expect(section.getByRole('link', { name: 'Involved' })).toHaveAttribute('aria-current', 'true')
  await expect(section.getByRole('link', { name: new RegExp(scored) })).toBeVisible()
  await expect(section.getByRole('link', { name: new RegExp(quiet) })).toHaveCount(0)
  await expect(section.getByRole('list', { name: 'Their part' })).toHaveText('1 goal')
  await player.screenshot({ path: 'test-results/profile-matches-involved.png', fullPage: true })

  // Team while in squad: both of the team's results.
  await section.getByRole('link', { name: 'Team while in squad' }).click()
  await expect(player).toHaveURL(/matches=squad/)
  await expect(section.getByRole('link', { name: new RegExp(scored) })).toBeVisible()
  await expect(section.getByRole('link', { name: new RegExp(quiet) })).toBeVisible()
  await expect(section.getByRole('list', { name: 'Their part' })).toHaveCount(0)
  await player.screenshot({ path: 'test-results/profile-matches-squad.png', fullPage: true })

  // The trust tabs keep the chosen match tab.
  await player.getByRole('link', { name: 'Pending', exact: true }).click()
  await expect(player).toHaveURL(/stats=pending.*matches=squad/)

  await admin.context().close()
  await player.context().close()
})
