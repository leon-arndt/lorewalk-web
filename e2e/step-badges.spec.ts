import { test, expect, type Page } from '@playwright/test'
import { seedProfile } from './profile-seed'

// The step achievements: 10,000 steps in a day, 7 such days in a row, and
// 100,000 steps in a month. A step that the app applies runs the check.

function dayKey(daysAgo: number): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const unlocked = (page: Page) => page.evaluate(() =>
  (JSON.parse(localStorage.getItem('lorewalk_profile')!).achievements as { id: string; unlockedAt: string | null }[])
    .filter((a) => a.unlockedAt).map((a) => a.id).sort())

async function addSteps(page: Page, label: string, times = 1) {
  for (let i = 0; i < times; i++) {
    await page.getByRole('button', { name: label }).click()
    await page.waitForTimeout(200)
  }
}

test('the seventh day in a row at 10,000 steps unlocks the day and the week badges', async ({ page }) => {
  const dailySteps: Record<string, number> = {}
  for (let i = 1; i <= 6; i++) dailySteps[dayKey(i)] = 12_000
  await seedProfile(page, { dailySteps })
  await page.goto('/profile')

  await addSteps(page, '+5,000 steps')
  await expect.poll(() => unlocked(page)).toEqual(['steps_day'])
  await addSteps(page, '+5,000 steps')
  await expect.poll(() => unlocked(page)).toEqual(['steps_day', 'steps_week'])
})

test('a day missing from the run keeps the week badge locked', async ({ page }) => {
  const dailySteps: Record<string, number> = {}
  for (let i = 1; i <= 7; i++) if (i !== 3) dailySteps[dayKey(i)] = 12_000
  await seedProfile(page, { dailySteps })
  await page.goto('/profile')
  await addSteps(page, '+5,000 steps', 2)
  await expect.poll(() => unlocked(page)).toEqual(['steps_day'])
})

function march(total: number): Record<string, number> {
  const days: Record<string, number> = {}
  for (let d = 1; d <= 20; d++) days[`2025-03-${String(d).padStart(2, '0')}`] = total / 20
  return days
}

test('100,000 steps in one month unlock the month badge', async ({ page }) => {
  await seedProfile(page, { dailySteps: { ...march(100_000), '2025-04-01': 9_000 } })
  await page.goto('/profile')
  await addSteps(page, '+100 steps')
  await expect.poll(() => unlocked(page)).toEqual(['steps_month'])
})

test('a month short of 100,000 steps keeps the month badge locked', async ({ page }) => {
  await seedProfile(page, { dailySteps: { ...march(99_000), '2025-04-01': 9_000 } })
  await page.goto('/profile')
  await addSteps(page, '+100 steps')
  await page.waitForTimeout(500)
  expect(await unlocked(page)).toEqual([])
})

test('a save from before the step badges gets them, and keeps its unlocks', async ({ page }) => {
  const old = ['first_step', 'explorer', 'history_buff', 'wanderer', 'legend', 'complete', 'nature_lover',
    'heritage_hunter', 'devout', 'museum_goer', 'streak_3', 'streak_7', 'level_5', 'level_10']
  await seedProfile(page, {
    achievements: old.map((id) => ({ id, name: id, description: '', icon: '⭐', unlockedAt: id === 'first_step' ? '2026-01-01T00:00:00Z' : null })),
  })
  await page.goto('/profile')
  await expect(page.getByText('1 / 17')).toBeVisible()
  await expect(page.getByText('Ten Thousand')).toBeVisible()
})
