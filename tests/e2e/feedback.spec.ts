import { expect, test, type Page } from '@playwright/test'
import {
  acceptDialogs,
  expectAccessible,
  freshPage,
  newUser,
  PASSWORD,
  rand,
  uniqueEmail,
  uniqueHandle,
} from './helpers'

async function createTeam(page: Page, name: string) {
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(name)
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
  return page.url().replace(/\/manage$/, '')
}

async function addPlayer(page: Page, name: string, number: number) {
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Add player' }) })
  await form.getByLabel('Full name').fill(name)
  await form.getByLabel('Shirt number').fill(String(number))
  await form.getByRole('button', { name: 'Add player' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
}

async function enterNewTeam(page: Page, name: string) {
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Enter team' }) })
  const newTab = form.getByRole('radio', { name: 'New team' })
  if (await newTab.isVisible()) await newTab.click()
  await form.getByLabel('Team name').fill(name)
  await form.getByRole('button', { name: 'Enter team' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible()
}

/** A 2-colour PNG made in the browser (left half red, right half blue), so moving it changes pixels. */
async function twoColourPng(page: Page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 400
    c.height = 100
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(0, 0, 200, 100)
    ctx.fillStyle = '#0000ff'
    ctx.fillRect(200, 0, 200, 100)
    return c.toDataURL('image/png').split(',')[1]!
  })
  return Buffer.from(b64, 'base64')
}

test('friendly: goal details fill in unknown goals, blank minute shows –, logger locks; share card tools', async ({
  page,
}) => {
  test.setTimeout(90_000)
  acceptDialogs(page)
  await newUser(page, 'Lia Logger')
  await createTeam(page, `Loggers ${rand()}`)
  await addPlayer(page, 'Fay Forward', 9)

  await page.goto('/friendlies/new')
  await page.getByRole('radio', { name: 'Not on The Scout' }).click()
  await page.getByLabel('Opponent name').fill(`Park Pals ${rand()}`)
  await page.getByLabel('Your goals').fill('7')
  await page.getByLabel('Their goals').fill('0')
  await page.getByRole('button', { name: 'Log result' }).click()
  await expect(page.getByLabel('Score 7 to 0')).toBeVisible()
  const matchUrl = page.url()

  // Goal details after the score: replaces an unknown goal instead of adding one.
  await page.getByLabel('Player', { exact: true }).selectOption({ label: '#9 Fay Forward' })
  await expect(page.getByText(/fills in one of .*7 unknown goals/)).toBeVisible()
  await page.getByRole('button', { name: 'Log goal' }).click()
  await expect(page.getByText(/fills in one of .*6 unknown goals/)).toBeVisible()
  await expect(page.getByLabel('Score 7 to 0')).toBeVisible()
  const timeline = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Match events' }) })
  await expect(timeline.getByText('Fay Forward')).toBeVisible()
  await expect(timeline.getByText('0′')).toHaveCount(0) // blank minute is "–", not 0′

  // The logger can lock a friendly (was "Only organisers can lock results").
  await page.getByRole('button', { name: 'Lock result', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Unlock result' })).toBeVisible()
  await expect(page.getByText(/Only organisers can lock/)).toHaveCount(0)

  // Share card: all 7 goals, Back, photo move + remove.
  await page.getByRole('link', { name: 'Create share card' }).click()
  await expect(page.getByRole('link', { name: 'Back to match' })).toHaveAttribute(
    'href',
    new URL(matchUrl).pathname,
  )
  await page.locator('input[type=file]').setInputFiles({
    name: 'bg.png',
    mimeType: 'image/png',
    buffer: await twoColourPng(page),
  })
  await expect(page.getByRole('button', { name: 'Remove photo' })).toBeVisible()
  const canvas = page.getByRole('img', { name: /Share card preview/ })
  const pixels = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL().length)
  await expect.poll(pixels).toBeGreaterThan(0)
  await canvas.screenshot({ path: 'test-results/share-card-7-0.png' })
  const before = await pixels()
  await page.getByLabel('Left – right').fill('0')
  await expect.poll(pixels).not.toBe(before) // moving the photo redraws the card
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Remove photo' }).click()
  await expect(page.getByRole('button', { name: 'Remove photo' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Use your photo' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to match' }).click()
  await expect(page).toHaveURL(matchUrl)
})

test('teams: mine first, captain picker, hand ownership to the captain', async ({ browser }) => {
  test.setTimeout(90_000)
  const owner = await freshPage(browser)
  const captain = await freshPage(browser)
  acceptDialogs(owner)
  await newUser(owner, 'Olga Owner')
  const { handle } = await newUser(captain, 'Cap Tain')
  const team = `Handover ${rand()}`
  await createTeam(owner, team)
  await addPlayer(owner, 'Pete One', 1)
  await addPlayer(owner, 'Rita Two', 2)

  const picker = owner.locator('form').filter({ has: owner.getByRole('button', { name: 'Set captain' }) })
  await picker.getByLabel('Captain').selectOption({ label: '#2 Rita Two' })
  await picker.getByRole('button', { name: 'Set captain' }).click()
  await expect(owner.getByText('Captain saved.')).toBeVisible()
  await expect(owner.getByRole('listitem').filter({ hasText: 'Rita Two' }).first()).toContainText('(C)')

  // Edit a player's details after adding them.
  const pete = owner.getByRole('listitem').filter({ hasText: 'Pete One' }).first()
  await pete.getByText('Edit', { exact: true }).click()
  await pete.getByLabel('Position').selectOption('GK')
  await pete.getByRole('button', { name: 'Save' }).click()
  await expect(pete.getByText('GK · no account linked')).toBeVisible()
  // Saving folds the editor away: the roster shows the new values, not a "Saved" form.
  await expect(pete.getByLabel('Position')).toBeHidden()

  await owner.goto('/teams')
  const mine = owner.getByRole('region', { name: 'Your teams' })
  await expect(mine.getByRole('link', { name: team, exact: true })).toBeVisible()
  await expect(mine.getByRole('link', { name: `Manage ${team}` })).toBeVisible()
  await expect(owner.getByRole('link', { name: 'Browse all teams' })).toBeVisible()
  await expectAccessible(owner)

  await mine.getByRole('link', { name: `Manage ${team}` }).click()
  const access = owner.getByRole('region', { name: 'Who runs this team' })
  await access.getByLabel('Their @handle').fill(`@${handle}`)
  await access.getByLabel('Access').selectOption('owner')
  await access.getByLabel(/Hand over ownership/).check()
  await access.getByRole('button', { name: 'Give access' }).click()
  await expect(access.getByText(`@${handle} now owns the team. You stay on as an admin.`)).toBeVisible()
  await expect(access.getByRole('listitem').filter({ hasText: 'Olga Owner' })).toContainText('admin')
  await expect(access.getByRole('listitem').filter({ hasText: 'Cap Tain' })).toContainText('owner')

  await captain.goto('/teams')
  await captain
    .getByRole('region', { name: 'Your teams' })
    .getByRole('link', { name: `Manage ${team}` })
    .click()
  await expect(captain.getByRole('heading', { name: 'Manage' })).toBeVisible()
})

test('tournament invite link: a newcomer signs up through it and enters a new team', async ({ browser }) => {
  test.setTimeout(90_000)
  const org = await freshPage(browser)
  const guest = await freshPage(browser)
  acceptDialogs(org)
  await newUser(org, 'Ines Inviter')
  await org.goto('/tournaments/new')
  await org.getByLabel('Competition name').fill(`Link Cup ${rand()}`)
  await org.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(org).toHaveURL(/\/manage$/)
  await org.getByRole('button', { name: 'Create invite link' }).click()
  const link = await org.getByLabel('Invite link').inputValue()
  expect(link).toMatch(/\/join\/[a-f0-9]{32}$/)

  await guest.goto(new URL(link).pathname)
  await expect(guest.getByText('You’re invited to')).toBeVisible()
  await expectAccessible(guest)
  await guest.getByRole('main').getByRole('link', { name: 'Create account' }).click()
  await guest.getByLabel('Email').fill(uniqueEmail('guest'))
  await guest.getByLabel('Password').fill(PASSWORD)
  await guest.getByRole('button', { name: 'Create account' }).click()
  await expect(guest.getByRole('heading', { name: 'Set up your profile' })).toBeVisible()
  await guest.getByLabel('Your name').fill('Gus Guest')
  await guest.getByLabel('Handle').fill(uniqueHandle('gus'))
  await guest.getByLabel('Date of birth').fill('1997-03-03')
  await guest.getByRole('button', { name: 'Let’s go' }).click()

  // Back on the join page, with no teams yet: create one on the spot.
  const team = `Gate Crashers ${rand()}`
  await guest.getByLabel('Team name').fill(team)
  await guest.getByRole('button', { name: 'Enter the tournament' }).click()
  await expect(guest).toHaveURL(/\/tournaments\/[a-z0-9-]+\/teams\?joined=1$/)
  await expect(guest.getByText(team).first()).toBeVisible()

  await org.reload()
  await expect(org.getByRole('listitem').filter({ hasText: team })).toBeVisible()
  await org.goto('/notifications')
  await expect(org.getByText(/joined .* with your invite link/)).toBeVisible()
})

test('conclude a league: champion, golden boot and summary cards', async ({ page }) => {
  test.setTimeout(90_000)
  acceptDialogs(page)
  await newUser(page, 'Cora Concluder')
  const home = `Winners ${rand()}`
  const away = `Others ${rand()}`
  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(`Final Day ${rand()}`)
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/manage$/)
  const base = page.url().replace(/\/manage$/, '')
  await enterNewTeam(page, home)
  await enterNewTeam(page, away)
  await page.getByRole('listitem').filter({ hasText: home }).getByRole('link', { name: 'Roster' }).click()
  await addPlayer(page, 'Gina Goals', 10)

  await page.goto(`${base}/manage`)
  await page.getByRole('button', { name: 'Generate fixtures' }).click()
  await expect(page.getByRole('button', { name: 'Generate fixtures' })).toHaveCount(0)
  await page
    .getByRole('link', { name: new RegExp(home) })
    .first()
    .click()
  await page.getByRole('button', { name: 'Live', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Live', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByLabel('Player', { exact: true }).selectOption({ label: '#10 Gina Goals' })
  await page.getByRole('button', { name: 'Log goal' }).click()
  await expect(page.getByLabel(/^Score 1 to 0$|^Score 0 to 1$/)).toBeVisible()
  await page.getByRole('button', { name: 'Full time' }).click()
  await expect(page.getByText('Full time', { exact: true }).first()).toBeVisible()

  await page.goto(`${base}/manage`)
  const conclude = page.getByRole('region', { name: 'Conclude tournament' })
  await expect(conclude.getByLabel('Champion')).toHaveValue(/.+/) // suggested from the table
  await expect(conclude.getByLabel('Champion').locator('option:checked')).toHaveText(home)
  await conclude.getByRole('button', { name: 'Conclude tournament' }).click()
  await expect(page).toHaveURL(base) // straight to the tournament home with the summary
  const summary = page.getByRole('region', { name: 'Tournament summary' })
  await expect(summary.getByText('Champions')).toBeVisible()
  await expect(summary.getByRole('link', { name: home })).toBeVisible()
  await expect(summary.getByText('Golden Boot')).toBeVisible()
  await expect(summary.getByText('Gina Goals').first()).toBeVisible()
  await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible()
  // Axe on the new summary only: the faded loser on result cards fails contrast already (KNOWN_ISSUES).
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  const { violations } = await new AxeBuilder({ page })
    .include('section[aria-label="Tournament summary"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])

  // Every award has its own share card.
  for (const award of ['Champions', 'Golden Boot', 'In numbers'])
    await expect(summary.getByRole('link', { name: `Share card: ${award}` })).toBeVisible()
  await expect(summary.getByRole('link', { name: 'Share card: Most assists' })).toHaveCount(0) // none logged
  await summary.getByRole('link', { name: 'Share card: Golden Boot' }).click()
  await expect(page.getByRole('heading', { name: 'Golden Boot' })).toBeVisible()
  await expect(page.getByRole('img', { name: /preview/i })).toBeVisible()

  // The win shows on the team's profile.
  await page.goto(base)
  await summary.getByRole('link', { name: home }).click()
  await expect(page.getByRole('region', { name: '1 tournament win' })).toBeVisible()
})

/** Press Continue in the confirm dialog (a no-op if the auto-accept handler already did). */
const confirmIfAsked = (page: Page) =>
  page
    .getByRole('button', { name: /^(Continue|Yes, do it)$/ })
    .click({ timeout: 2000 })
    .catch(() => {})

test('groups: draw groups, play the group stage, then create the knockout stage', async ({ page }) => {
  test.setTimeout(120_000)
  acceptDialogs(page)
  await newUser(page, 'Gil Groups')
  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(`Group Cup ${rand()}`)
  await page.locator('label').filter({ hasText: 'Group tables, then knockouts.' }).click()
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/manage$/)
  const base = page.url().replace(/\/manage$/, '')

  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Enter team' }) })
  for (const n of ['North', 'South', 'East', 'West']) {
    const newTab = form.getByRole('radio', { name: 'New team' })
    if (await newTab.isVisible()) await newTab.click()
    await form.getByLabel('Team name').fill(`${n} ${rand()}`)
    await form.getByLabel('Group').fill('A')
    await form.getByRole('button', { name: 'Enter team' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: n })).toBeVisible()
  }

  // Random draw into 2 groups, then groups can still be edited by hand.
  await page.getByLabel('Groups', { exact: true }).selectOption('2')
  await page.getByRole('button', { name: 'Draw groups' }).click()
  await expect(page.getByText('Drawn into 2 groups.')).toBeVisible()
  const groupBoxes = page.getByRole('textbox', { name: /^Group for / })
  await expect(groupBoxes).toHaveCount(4)
  // The boxes pick up the new groups once the page refreshes.
  await expect
    .poll(() => groupBoxes.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value).sort()))
    .toEqual(['A', 'A', 'B', 'B'])

  // The draw can be undone, and done again.
  await page.getByRole('button', { name: 'Clear all groups' }).click()
  await confirmIfAsked(page)
  await expect
    .poll(() => groupBoxes.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value).join('')))
    .toBe('')
  await page.getByLabel('Groups', { exact: true }).selectOption('2')
  await page.getByRole('button', { name: 'Draw groups' }).click()
  await confirmIfAsked(page)
  await expect
    .poll(() => groupBoxes.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value).sort()))
    .toEqual(['A', 'A', 'B', 'B'])

  await page.getByRole('button', { name: 'Generate fixtures' }).click()
  await expect(page.getByRole('button', { name: 'Generate fixtures' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Reset unplayed fixtures' })).toBeVisible()

  // Play both group matches (draws are fine in a group).
  const fixtures = await page
    .locator('a[href^="/matches/"]')
    .evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute('href')!))])
  expect(fixtures).toHaveLength(2)
  for (const href of fixtures) {
    await page.goto(href)
    await page.getByRole('button', { name: 'Full time' }).click()
    await expect(page.getByRole('button', { name: 'Full time' })).toHaveAttribute('aria-pressed', 'true')
  }

  await page.goto(`${base}/manage`)
  await page.getByLabel('Teams through per group').selectOption('1')
  await page.getByRole('button', { name: 'Create knockout stage' }).click()
  await expect(page.getByRole('heading', { name: 'Knockout stage is on' })).toBeVisible()

  // The seeding can be changed and redrawn: the two group winners swap seeds.
  const seeding = page.getByRole('list', { name: 'Seeding' })
  const firstPair = page.getByRole('list', { name: 'First round pairings' }).getByRole('listitem').first()
  const before = (await firstPair.textContent())!
  await seeding
    .getByRole('button', { name: /^Move .* down$/ })
    .first()
    .click()
  await expect(firstPair).not.toHaveText(before)
  await page.getByRole('button', { name: 'Save seeding' }).click()
  await confirmIfAsked(page)
  await expect(page.getByRole('button', { name: 'Save seeding' })).toBeDisabled()
  await expect(firstPair).not.toHaveText(before)

  // ...or the knockout stage undone, and created again.
  await page.getByRole('button', { name: 'Undo knockout stage' }).click()
  await confirmIfAsked(page)
  await expect(page.getByRole('button', { name: 'Create knockout stage' })).toBeVisible()
  await page.getByRole('button', { name: 'Create knockout stage' }).click()
  await expect(page.getByRole('heading', { name: 'Knockout stage is on' })).toBeVisible()

  await page.getByRole('link', { name: 'Knockouts', exact: true }).click()
  await expect(page.getByText('Final').first()).toBeVisible()
})
