import { expect, test, type Page } from '@playwright/test'
import { acceptDialogs, freshPage, newUser, rand } from './helpers'

async function createTeam(page: Page, name: string) {
  await page.goto('/teams/new')
  await page.getByLabel('Team name').fill(name)
  await page.getByRole('button', { name: /Create team/ }).click()
  await expect(page).toHaveURL(/\/teams\/[a-z0-9-]+\/manage$/)
}

test('invite link: join with an existing team, then one more, then the limit of 2 applies', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const host = await freshPage(browser)
  acceptDialogs(host)
  await newUser(host, 'Hana Host')
  await host.goto('/tournaments/new')
  await host.getByLabel('Competition name').fill(`Two Cup ${rand()}`)
  await host.getByRole('button', { name: /Create & add teams/ }).click()
  await expect(host).toHaveURL(/\/manage$/)
  const base = host.url().replace(/\/manage$/, '')
  await host.getByRole('button', { name: 'Create invite link' }).click()
  const link = await host.locator('input[value*="/join/"]').inputValue()
  const joinPath = new URL(link).pathname

  const coach = await freshPage(browser)
  acceptDialogs(coach)
  await newUser(coach, 'Cody Coach')
  const names = [`Alpha ${rand()}`, `Bravo ${rand()}`, `Charlie ${rand()}`]
  for (const n of names) await createTeam(coach, n)

  // The link offers the coach's existing teams (no need to create a new one).
  await coach.goto(joinPath)
  await expect(coach.getByRole('radio', { name: 'My team' })).toBeChecked()
  await coach.getByLabel('Team', { exact: true }).selectOption({ label: names[0]! })
  await coach.getByRole('button', { name: 'Enter the tournament' }).click()
  await expect(coach).toHaveURL(/\/teams\?joined=1/)

  // One team in: the tournament still offers to enter another.
  await coach.goto(base)
  await expect(coach.getByRole('link', { name: 'Enter another team' })).toBeVisible()
  await coach.goto(joinPath)
  await expect(coach.getByText(`${names[0]} is already in. You can enter 1 more team.`)).toBeVisible()
  const options = coach.getByLabel('Team', { exact: true }).locator('option')
  await expect(options).toHaveCount(2) // the entered team is no longer listed
  await coach.getByLabel('Team', { exact: true }).selectOption({ label: names[1]! })
  await coach.getByRole('button', { name: 'Enter the tournament' }).click()
  await expect(coach).toHaveURL(/\/teams\?joined=1/)

  // Two teams in: that's the limit, on the link, the request page and the header.
  await coach.goto(joinPath)
  await expect(coach.getByText(/One person can enter up to 2 teams/)).toBeVisible()
  await expect(coach.getByRole('button', { name: 'Enter the tournament' })).toHaveCount(0)
  await coach.goto(`${base}/request`)
  await expect(coach.getByText(/One person can enter up to 2 teams/)).toBeVisible()
  await coach.goto(base)
  await expect(coach.getByRole('link', { name: /Ask to join|Enter another team/ })).toHaveCount(0)
})
