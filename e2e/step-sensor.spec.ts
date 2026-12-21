import { test, expect } from '@playwright/test'

// The hardware step counter exists only in the Android app, so these tests run
// the rule that turns its running total into the steps of each day.

type Reading = { steps: number; bootAt: number }
type State = { date: string; steps: number; lastCount: number; bootAt: number }

async function advance(page: import('@playwright/test').Page, prev: State | null, reading: Reading, today: string): Promise<State> {
  return page.evaluate(async ({ prev, reading, today }) => {
    const mod = await import('/src/lib/stepSensor.ts')
    return mod.advanceSensorSteps(prev, reading, today)
  }, { prev, reading, today })
}

const BOOT = 1_766_000_000_000

test.beforeEach(async ({ page }) => {
  await page.goto('/settings')
})

test('the first read starts the count at 0, then each read adds its difference', async ({ page }) => {
  const first = await advance(page, null, { steps: 52_000, bootAt: BOOT }, '2026-12-21')
  expect(first).toEqual({ date: '2026-12-21', steps: 0, lastCount: 52_000, bootAt: BOOT })
  const second = await advance(page, first, { steps: 53_250, bootAt: BOOT + 40 }, '2026-12-21')
  expect(second.steps).toBe(1_250)
  expect(second.lastCount).toBe(53_250)
})

test('a walk with the app closed overnight goes to the day of the next read', async ({ page }) => {
  const evening: State = { date: '2026-12-20', steps: 8_000, lastCount: 60_000, bootAt: BOOT }
  const morning = await advance(page, evening, { steps: 62_400, bootAt: BOOT }, '2026-12-21')
  expect(morning).toEqual({ date: '2026-12-21', steps: 2_400, lastCount: 62_400, bootAt: BOOT })
})

test('a restart of the phone counts the steps after it, and never a negative count', async ({ page }) => {
  const before: State = { date: '2026-12-21', steps: 3_000, lastCount: 70_000, bootAt: BOOT }
  const after = await advance(page, before, { steps: 900, bootAt: BOOT + 5 * 3_600_000 }, '2026-12-21')
  expect(after.steps).toBe(3_900)
  expect(after.lastCount).toBe(900)
})

test('the browser has no step sensor, so Settings shows no switch for it', async ({ page }) => {
  await expect(page.getByText('Count steps with the step sensor')).toHaveCount(0)
})
