import { test, expect, type Page } from '@playwright/test'
import { makeProfile } from './profile-seed'

// The Monthly Step Goal and the Step Tokens: a month with the goal and with
// Premium is a goal month, and each goal month earns its own token. The player
// takes the pickup code in one of the 3 months after it. The test serves a tiny
// map style, so it needs no tile server.
test.use({ viewport: { width: 390, height: 760 } })

const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }

async function open(page: Page, overrides: Record<string, unknown>) {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  await page.addInitScript((p) => {
    if (localStorage.getItem('lorewalk_profile')) return
    localStorage.setItem('lorewalk_profile', JSON.stringify(p))
    localStorage.setItem('lorewalk.connectionMode', 'offline')
  }, makeProfile(overrides))
  await page.goto('/profile')
}

const profile = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!))
const pad = (n: number) => String(n).padStart(2, '0')
const now = new Date()
const monthKey = (back: number) => {
  const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
const monthName = (back: number) => new Date(now.getFullYear(), now.getMonth() - back, 1)
  .toLocaleDateString('en', { month: 'long', year: 'numeric' })
const thisMonth = monthKey(0)
const today = `${thisMonth}-${pad(now.getDate())}`
const premium = { isPremium: true, premiumInterval: 'monthly' }

async function closeReward(page: Page) {
  // The reward screen ignores a tap in its first 600 ms, and a tap during
  // its reveal only skips to the end. Tap until it closes.
  const title = page.getByText('Token ready for pickup!')
  await expect(async () => {
    if (await title.isVisible()) await title.click({ timeout: 1_000 })
    await expect(title).toBeHidden({ timeout: 500 })
  }).toPass({ timeout: 10_000 })
}

test('a free player sees the goal, and the month does not count', async ({ page }) => {
  await open(page, { dailySteps: { [today]: 50_000 } })
  const section = page.getByTestId('step-tokens')
  await expect(section).toContainText('Collected: 0')
  await expect(section).toContainText('50,000 / 200,000 steps')
  await expect(section).toContainText('Only months with Premium count.')

  await section.getByRole('button', { name: 'Go Premium' }).click()
  await expect(page.getByText(/Each goal month earns a real metal token with its own design/)).toBeVisible()
})

test('a month with the goal counts when the player gets Premium, and its token waits for next month', async ({ page }) => {
  await open(page, { dailySteps: { [today]: 200_000 } })
  const section = page.getByTestId('step-tokens')
  expect((await profile(page)).stepGoalMonths).toEqual([])

  await page.getByRole('button', { name: /Toggle Premium/ }).click()
  await expect(section).toContainText(`Goal reached. Pick up this token at a Community Walk from ${monthName(-1)}.`)
  expect((await profile(page)).stepGoalMonths).toEqual([thisMonth])
  await expect(section.getByRole('button', { name: /Get pickup code/ })).toHaveCount(0)
})

test('the token of last month is ready, and the claim gives a pickup code', async ({ page }) => {
  await open(page, { ...premium, stepGoalMonths: [monthKey(1)] })
  const section = page.getByTestId('step-tokens')
  const ready = section.getByTestId(`step-token-ready-${monthKey(1)}`)
  await expect(ready).toContainText(`${monthName(1)} token`)
  await expect(ready).toContainText(`Pick it up by the end of ${monthName(-2)}`)

  await ready.getByRole('button', { name: /Get pickup code/ }).click()
  await expect(page.getByText('Token ready for pickup!')).toBeVisible()
  await closeReward(page)
  await expect(section).toContainText('Collected: 1')
  await expect(ready).toHaveCount(0)
  expect((await profile(page)).stepTokens.map((x: { monthKey: string }) => x.monthKey)).toEqual([monthKey(1)])

  await page.getByTestId(`step-token-${monthKey(1)}`).click()
  await expect(page.getByText(/Pickup code since/)).toBeVisible()
})

test('two missed walks: both tokens wait, and the player claims each one', async ({ page }) => {
  await open(page, { ...premium, stepGoalMonths: [monthKey(2), monthKey(1)] })
  const section = page.getByTestId('step-tokens')
  await expect(section.getByRole('button', { name: /Get pickup code/ })).toHaveCount(2)

  await section.getByTestId(`step-token-ready-${monthKey(2)}`).getByRole('button').click()
  await closeReward(page)
  await section.getByTestId(`step-token-ready-${monthKey(1)}`).getByRole('button').click()
  await closeReward(page)
  await expect(section).toContainText('Collected: 2')
})

test('a token waits 3 months, then the pickup time ends', async ({ page }) => {
  await open(page, { ...premium, stepGoalMonths: [monthKey(4), monthKey(3)] })
  const section = page.getByTestId('step-tokens')
  await expect(section.getByTestId(`step-token-ready-${monthKey(3)}`)).toBeVisible()
  await expect(section.getByTestId(`step-token-ready-${monthKey(4)}`)).toHaveCount(0)

  await page.getByTestId(`step-token-${monthKey(4)}`).click()
  await expect(page.getByText(`Not picked up. The pickup time ended in ${monthName(1)}.`)).toBeVisible()
})

test('a claimed token shows its pickup code until the pickup time ends', async ({ page }) => {
  const claimed = { monthKey: monthKey(1), claimedAt: new Date().toISOString(), claimCode: 'abc123' }
  await open(page, { ...premium, stepGoalMonths: [monthKey(1)], stepTokens: [claimed] })
  await page.getByTestId(`step-token-${monthKey(1)}`).click()
  await expect(page.getByTestId('step-token-pickup').locator('img')).toBeVisible()
})

test('a Premium player below the goal earns nothing this month', async ({ page }) => {
  await open(page, { ...premium, dailySteps: { [today]: 199_999 } })
  const section = page.getByTestId('step-tokens')
  await expect(section).toContainText('199,999 / 200,000 steps')
  await page.getByTestId(`step-token-${thisMonth}`).click()
  await expect(page.getByText(`Walk 200,000 steps in ${monthName(0)} with Premium to earn it.`)).toBeVisible()
  expect((await profile(page)).stepGoalMonths).toEqual([])
})

test('a token from the old ladder leaves the save', async ({ page }) => {
  const old = { milestone: 1, monthKey: '2000-01', claimedAt: '2000-01-15T04:00:00.000Z' }
  await open(page, { ...premium, stepTokens: [old] })
  await expect(page.getByTestId('step-tokens')).toContainText('Collected: 0')
})
