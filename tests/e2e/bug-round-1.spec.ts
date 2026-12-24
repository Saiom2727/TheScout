import { expect, test, type Page } from '@playwright/test'
import { acceptDialogs, freshPage, newUser, rand } from './helpers'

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

/** `YYYY-MM-DDTHH:MM` for a datetime-local input, `days` from now. */
function localDateTime(days: number) {
  const d = new Date(Date.now() + days * 86_400_000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

test('APP-6 team create/edit errors; APP-1 event and access forms stay in sync after saving; APP-7 OG image', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000)
  acceptDialogs(page)

  // A second account to give access to.
  const other = await freshPage(browser)
  const { handle: otherHandle } = await newUser(other, 'Ada Admin')
  await other.context().close()

  await newUser(page, 'Bo Builder')

  // APP-6: create form shows the name error next to the field.
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill('A')
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page.getByText('Enter a team name.')).toBeVisible()
  await expect(page.getByLabel('Team name')).toHaveAttribute('aria-invalid', 'true')

  const team = `Builders ${rand()}`
  await createTeam(page, team)
  await addPlayer(page, 'Pip Player', 4)

  // APP-6: edit form shows field errors too.
  const details = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save team' }) })
  await details.getByLabel('Team name').fill('B')
  await details.getByLabel('Short').fill('A-B')
  await details.getByRole('button', { name: 'Save team' }).click()
  await expect(details.getByText('Enter a team name.')).toBeVisible()
  await expect(details.getByText('Up to 4 letters or numbers.')).toBeVisible()

  // APP-1: after granting Owner, the select, the hand-over box and state agree (back to Admin).
  const access = page.locator('form').filter({ has: page.getByRole('button', { name: 'Give access' }) })
  await access.getByLabel('Their @handle').fill(`@${otherHandle}`)
  await access.getByLabel('Access').selectOption('owner')
  await expect(access.getByText('Hand over ownership')).toBeVisible()
  await access.getByRole('button', { name: 'Give access' }).click()
  await expect(access.getByText(`@${otherHandle} is now an owner.`)).toBeVisible()
  await expect(access.getByLabel('Access')).toHaveValue('admin')
  await expect(access.getByText('Hand over ownership')).toHaveCount(0)

  // APP-1: Log an event resets to Goal in the select, the button label and the Assist box.
  await page.goto('/friendlies/new')
  await page.getByRole('radio', { name: 'Not on The Scout' }).click()
  await page.getByLabel('Opponent name').fill(`Park Pals ${rand()}`)
  await page.getByLabel('Your goals').fill('1')
  await page.getByLabel('Their goals').fill('0')
  await page.getByRole('button', { name: 'Log result' }).click()
  await expect(page.getByLabel('Score 1 to 0')).toBeVisible()
  await page.getByLabel('Event').selectOption('yellow_card')
  await expect(page.getByLabel('Assist')).toHaveCount(0)
  await page.getByLabel('Player', { exact: true }).selectOption({ label: '#4 Pip Player' })
  await page.getByRole('button', { name: 'Log yellow card' }).click()
  const timeline = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Match events' }) })
  await expect(timeline.getByText('Pip Player')).toBeVisible()
  await expect(page.getByLabel('Event')).toHaveValue('goal')
  await expect(page.getByRole('button', { name: 'Log goal' })).toBeVisible()
  await expect(page.getByLabel('Assist')).toBeVisible()

  // APP-7: the link preview still renders.
  const og = await page.locator('meta[property="og:image"]').getAttribute('content')
  const res = await page.request.get(og!)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('image/png')
})

test('APP-3 entry form after last own team; APP-6 settings errors; APP-4/5 Tap-Pad shows server errors', async ({
  page,
}) => {
  test.setTimeout(120_000)
  acceptDialogs(page)
  await newUser(page, 'Oli Organiser')
  const mine = `Own Side ${rand()}`
  const guest = `Guests ${rand()}`
  await createTeam(page, mine)

  await page.goto('/tournaments/new')
  await page.getByLabel('Competition name').fill(`Cup ${rand()}`)
  await page.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(page).toHaveURL(/\/tournaments\/[a-z0-9-]+\/manage$/)
  const manageUrl = page.url()

  // APP-3: enter my only team, then the form must fall back to "new team".
  const entry = page.locator('form').filter({ has: page.getByRole('button', { name: 'Enter team' }) })
  await expect(entry.getByRole('radio', { name: 'My teams' })).toBeVisible()
  await entry.getByLabel('Team', { exact: true }).selectOption({ label: mine })
  await entry.getByRole('button', { name: 'Enter team' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: mine })).toBeVisible()
  await expect(entry.getByRole('radio', { name: 'My teams' })).toHaveCount(0)
  // A one-letter name is caught by the form, not by the database constraint.
  await entry.getByLabel('Team name').fill('A')
  await entry.getByRole('button', { name: 'Enter team' }).click()
  await expect(entry.getByText('Team name needs at least 2 characters.')).toBeVisible()
  await expect(entry.getByLabel('Team name')).toHaveAttribute('aria-invalid', 'true')
  await expect(entry.getByText(/check constraint/)).toHaveCount(0)
  await entry.getByLabel('Team name').fill(guest)
  await entry.getByRole('button', { name: 'Enter team' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: guest })).toBeVisible()

  // APP-6: settings form highlights the fields the server rejects.
  const settings = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save settings' }) })
  await settings.getByLabel('Season').fill('')
  await settings.getByLabel('Win').fill('99')
  await settings.getByLabel('Minutes').fill('5')
  await settings.getByRole('button', { name: 'Save settings' }).click()
  await expect(settings.getByLabel('Season')).toHaveAttribute('aria-invalid', 'true')
  await expect(settings.getByLabel('Win')).toHaveAttribute('aria-invalid', 'true')
  await expect(settings.getByLabel('Minutes')).toHaveAttribute('aria-invalid', 'true')
  await expect(settings.getByLabel('Draw')).not.toHaveAttribute('aria-invalid', 'true')

  // A fixture five days out: it can't go live yet and takes no events.
  await page.goto(manageUrl)
  const fixture = page.locator('form').filter({ has: page.getByRole('button', { name: 'Add fixture' }) })
  await fixture.getByLabel('Home').selectOption({ label: mine })
  await fixture.getByLabel('Away').selectOption({ label: guest })
  await fixture.getByLabel(/^Kick-off/).fill(localDateTime(5))
  await fixture.getByRole('button', { name: 'Add fixture' }).click()
  await expect(fixture.getByText('Fixture added.')).toBeVisible()
  await page
    .getByRole('link', { name: new RegExp(mine) })
    .first()
    .click()
  await expect(page).toHaveURL(/\/matches\/[0-9a-f-]{36}$/)
  const matchUrl = page.url()
  await page.goto(`${matchUrl}/score`)

  // APP-5: a server rejection says why, with no "No connection" Retry chip.
  await expect(async () => {
    await page.getByRole('button', { name: new RegExp(`^Goal for ${mine}`) }).click()
    await expect(page.getByRole('button', { name: 'Unknown' })).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Unknown' }).click()
  await page.getByRole('button', { name: 'No assist' }).click()
  await expect(page.getByRole('status')).toHaveText(
    'Not saved: Start the match (set it live) before logging events',
  )
  await expect(page.getByRole('button', { name: /^Retry/ })).toHaveCount(0)
  await expect(page.getByText(/No connection/)).toHaveCount(0)

  // APP-4: "Live" shows why it can't start.
  await page.getByRole('button', { name: 'Live', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('This match kicks off on')
  await expect(page.getByRole('button', { name: 'Live', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  )

  // APP-5: a real network failure still offers Retry.
  await page.route(`**/matches/*/score`, (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  )
  await page.getByRole('button', { name: `Yellow for ${mine}` }).click()
  await page.getByRole('button', { name: 'Unknown' }).click()
  await expect(page.getByText('No connection — not saved yet:')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Retry Yellow/ })).toBeVisible()
})
