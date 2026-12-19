import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { acceptDialogs, expectAccessible, freshPage, newUser, rand } from './helpers'

/** Pretend a day has passed since the last ask, straight in the local DB (the 24h limit is server-side). */
function dayPasses(matchId: string) {
  const project = readFileSync('supabase/config.jsonc', 'utf8').match(/"project_id"\s*:\s*"([^"]+)"/)![1]
  execFileSync('docker', [
    'exec',
    `supabase_db_${project}`,
    'psql',
    '-U',
    'postgres',
    '-c',
    `update audit.match_log set at = at - interval '25 hours' where match_id = '${matchId}'`,
  ])
}

async function createTeam(page: Page, name: string) {
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(name)
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
  return page.url().match(/\/teams\/([a-z0-9-]+)\/manage$/)![1]!
}

test('friendly: the logging team reminds the opponent to confirm, once a day', async ({ browser }) => {
  // Two sign-ups, two teams, a friendly, a reminder and a confirm: ~20s alone, near 30s in a busy run.
  test.setTimeout(60_000)
  const home = await freshPage(browser)
  const away = await freshPage(browser)
  acceptDialogs(home)
  acceptDialogs(away)
  await newUser(home, 'Rhea Reminder')
  await newUser(away, 'Otto Opponent')
  const homeTeam = `Nudgers ${rand()}`
  const awayTeam = `Sleepers ${rand()}`
  await createTeam(home, homeTeam)
  const awaySlug = await createTeam(away, awayTeam)

  await home.goto('/friendlies/new')
  await home.getByLabel('Opponent team').fill(awaySlug)
  await home.getByLabel('Your goals').fill('2')
  await home.getByLabel('Their goals').fill('0')
  await home.getByRole('button', { name: 'Log result' }).click()
  await expect(home).toHaveURL(/\/matches\/[0-9a-f-]+$/)
  const matchId = home.url().split('/').pop()!

  // Just logged: they were notified, so no reminder for a day.
  const waiting = home.getByRole('region', { name: 'Waiting for confirmation' })
  await expect(waiting).toContainText(`Waiting for ${awayTeam} to confirm`)
  await expect(waiting).toContainText('Next reminder possible')
  await expect(waiting.getByRole('button', { name: 'Send reminder' })).toHaveCount(0)

  dayPasses(matchId)
  await home.reload()
  await waiting.getByRole('button', { name: 'Send reminder' }).click()
  await expect(waiting.getByRole('button', { name: 'Send reminder' })).toHaveCount(0)
  await expect(waiting).toContainText('Next reminder possible')
  await home.screenshot({ path: 'test-results/friendly-reminder.png' })

  // The opponent's team page lists it for its admins.
  await away.goto(`/teams/${awaySlug}`)
  const pendingBox = away.getByRole('region', { name: 'Results awaiting confirmation' })
  await expect(pendingBox.getByRole('link', { name: 'Confirm or dispute this result' })).toBeVisible()

  // The opponent's admin gets it and can confirm from the match.
  await away.goto('/notifications')
  await expect(away.getByText(/Reminder from .*please confirm or dispute the/)).toBeVisible()
  await away.goto(`/matches/${matchId}`)
  await away.getByRole('button', { name: 'Confirm result' }).click()
  // Wait for the whole section to go (the server re-render after the confirm is saved):
  // the button alone loses its name to a spinner while the action is still in flight.
  await expect(away.getByRole('region', { name: 'Confirm result' })).toHaveCount(0)

  // Confirmed: nothing left to remind.
  await home.reload()
  await expect(home.getByRole('region', { name: 'Waiting for confirmation' })).toHaveCount(0)

  await home.context().close()
  await away.context().close()
})

test('friendly: one person running both teams is told nobody can confirm, no silent reminder', async ({
  page,
}) => {
  acceptDialogs(page)
  await newUser(page, 'Solo Owner')
  const mine = `Solo A ${rand()}`
  const other = `Solo B ${rand()}`
  await createTeam(page, mine)
  const otherSlug = await createTeam(page, other)

  await page.goto('/friendlies/new')
  await page.getByLabel('Your team').selectOption({ label: mine })
  await page.getByLabel('Opponent team').fill(otherSlug)
  await page.getByLabel('Your goals').fill('1')
  await page.getByLabel('Their goals').fill('1')
  await page.getByRole('button', { name: 'Log result' }).click()
  await expect(page).toHaveURL(/\/matches\/[0-9a-f-]+$/)
  const matchId = page.url().split('/').pop()!
  dayPasses(matchId)
  await page.reload()

  await expect(page.getByText(`Nobody else runs ${other} on The Scout`)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send reminder' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Confirm result' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/friendly-solo-match.png' })

  await page.goto(`/teams/${otherSlug}`)
  await expect(
    page
      .getByRole('region', { name: 'Results awaiting confirmation' })
      .getByText(`You logged this for the other team, so another ${other} admin has to confirm it.`),
  ).toBeVisible()
  await page.screenshot({ path: 'test-results/friendly-solo-team.png', fullPage: true })
  await expectAccessible(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await expectAccessible(page)
  await page.screenshot({ path: 'test-results/friendly-solo-team-dark.png', fullPage: true })
})
