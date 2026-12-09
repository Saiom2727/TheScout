import { expect, test, type Page } from '@playwright/test'
import { acceptDialogs, freshPage, expectAccessible, newUser, rand } from './helpers'

async function enterNewTeam(page: Page, name: string) {
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Enter team' }) })
  const newTab = form.getByRole('radio', { name: 'New team' })
  if (await newTab.isVisible()) await newTab.click()
  await form.getByLabel('Team name').fill(name)
  await form.getByRole('button', { name: 'Enter team' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
}

async function addPlayer(page: Page, name: string, number: number, position: string) {
  // Scope to the add form: the invite form and each player's Edit form also have these labels.
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Add player' }) })
  await form.getByLabel('Full name').fill(name)
  await form.getByLabel('Shirt number').fill(String(number))
  await form.getByLabel('Position').selectOption(position)
  await form.getByRole('button', { name: 'Add player' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
}

test('host a tournament: teams → players → fixtures → live scoring → table, stats and feed', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000)
  acceptDialogs(page)
  await newUser(page, 'Hana Host')
  const home = `Riverside ${rand()}`
  const away = `Northside ${rand()}`
  const comp = `Sunday League ${rand()}`

  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(comp)
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/tournaments\/[a-z0-9-]+\/manage$/)
  const base = page.url().replace(/\/manage$/, '')

  await enterNewTeam(page, home)
  await enterNewTeam(page, away)
  await expectAccessible(page)

  await page.getByRole('listitem').filter({ hasText: home }).getByRole('link', { name: 'Roster' }).click()
  await addPlayer(page, 'Sam Striker', 9, 'FWD')
  await addPlayer(page, 'Will Winger', 7, 'MID')
  await expectAccessible(page)

  await page.goto(`${base}/manage`)
  await page.getByRole('button', { name: 'Generate fixtures' }).click()
  // The generator disappears once fixtures exist; the fixture list appears.
  await expect(page.getByRole('button', { name: 'Generate fixtures' })).toHaveCount(0)

  await page
    .getByRole('link', { name: new RegExp(home) })
    .first()
    .click()
  await expect(page).toHaveURL(/\/matches\/[0-9a-f-]{36}$/)
  const matchUrl = page.url()

  // A second browser (a fan) watches the match live.
  const fan = await freshPage(browser)
  await fan.goto(matchUrl)
  await expect(fan.getByRole('region', { name: 'Scorekeeper' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Live', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Live', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByLabel('Minute').fill('12')
  await page.getByLabel('Player', { exact: true }).selectOption({ label: '#9 Sam Striker' })
  await page.getByLabel('Assist').selectOption({ label: '#7 Will Winger' })
  await page.getByRole('button', { name: 'Log goal' }).click()
  await expect(page.getByLabel('Score 1 to 0')).toBeVisible()
  await expect(page.getByText('assist Will Winger')).toBeVisible()
  await expectAccessible(page)

  await expect(fan.getByLabel('Score 1 to 0')).toBeVisible({ timeout: 10_000 }) // Realtime, no reload
  await fan.context().close()

  // Tap-Pad: away goal (unknown scorer, no assist) then undo it.
  await page.getByRole('link', { name: 'Open Tap-Pad' }).click()
  // Retry the tap until the page has hydrated and the player sheet opens (slow under a full run).
  await expect(async () => {
    await page.getByRole('button', { name: new RegExp(`^Goal for ${away}`) }).click()
    await expect(page.getByRole('button', { name: 'Unknown' })).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Unknown' }).click()
  await page.getByRole('button', { name: 'No assist' }).click()
  await expect(page.getByLabel('Score 1 to 1')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByLabel('Score 1 to 0')).toBeVisible()
  await expectAccessible(page)
  await page.goto(matchUrl)

  await page.getByRole('button', { name: 'Full time' }).click()
  await expect(page.getByText('Full time', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Lock result (Verified)' }).click()
  await expect(page.getByText('Verified', { exact: true }).first()).toBeVisible()

  await page.goto(`${base}/table`)
  const row = page.getByRole('row').filter({ hasText: home })
  await expect(row.getByRole('cell').nth(8)).toHaveText('3')
  await expectAccessible(page)

  await page.goto(`${base}/stats`)
  await expect(page.getByText('Sam Striker').first()).toBeVisible()
  await expectAccessible(page)

  // The result appears in the feed as an activity card.
  await page.goto('/')
  await expect(
    page.getByRole('article').filter({ hasText: 'Result' }).filter({ hasText: home }).first(),
  ).toBeVisible()
})

test('roster claim: a player claims their spot and the admin approves', async ({ browser }) => {
  const admin = await freshPage(browser)
  const player = await freshPage(browser)
  acceptDialogs(admin)
  acceptDialogs(player)
  await newUser(admin, 'Ari Admin')
  const { handle: playerHandle } = await newUser(player, 'Bea Player')
  const team = `Claimers ${rand()}`

  await admin.goto('/teams/new')
  await admin.getByLabel('Team name').fill(team)
  await admin.getByRole('button', { name: /Create team/ }).click()
  await expect(admin).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
  const teamUrl = admin.url().replace(/\/manage$/, '')
  await addPlayer(admin, 'Bea Player', 10, 'MID')

  await player.goto(teamUrl)
  await player.getByRole('button', { name: 'This is me' }).click()
  await expect(player.getByText('Claim pending')).toBeVisible()
  await expectAccessible(player)

  await admin.reload()
  await admin.getByRole('button', { name: 'Approve' }).click()
  await expect(admin.getByText(`linked to @${playerHandle}`)).toBeVisible()

  await player.goto(`/u/${playerHandle}`)
  await expect(player.getByRole('link', { name: new RegExp(team) })).toBeVisible()
  await admin.context().close()
  await player.context().close()
})

test('organisation with several admins', async ({ browser }) => {
  const owner = await freshPage(browser)
  const helper = await freshPage(browser)
  const { handle: helperHandle } = await newUser(helper, 'Hal Helper')
  await newUser(owner, 'Olga Owner')
  const handle = `club_${rand().toLowerCase()}`

  await owner.goto('/orgs/new')
  await owner.getByLabel('Name').fill('Kingsway Academy')
  await owner.getByLabel('Handle').fill(handle)
  await owner.getByLabel('Type').selectOption('academy')
  await owner.getByRole('button', { name: 'Create organisation' }).click()
  await expect(owner).toHaveURL(new RegExp(`/org/${handle}$`))
  await expectAccessible(owner)

  await owner.getByRole('link', { name: 'Manage' }).click()
  await owner.getByLabel('Their handle').fill(helperHandle)
  await owner.getByLabel('Role').selectOption('manager')
  await owner.getByRole('button', { name: 'Add / change role' }).click()
  await expect(owner.getByRole('status')).toContainText('is now a manager')

  // The manager can add a team under the academy.
  await helper.goto('/teams/new')
  await helper.getByLabel('Team name').fill(`Kingsway U18 ${rand()}`)
  await helper.getByLabel('Belongs to').selectOption({ label: 'Kingsway Academy' })
  await helper.getByRole('button', { name: /Create team/ }).click()
  await expect(helper).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
  await helper.goto(helper.url().replace(/\/manage$/, ''))
  await expect(helper.getByRole('link', { name: 'Kingsway Academy' })).toBeVisible()
  await owner.context().close()
  await helper.context().close()
})
