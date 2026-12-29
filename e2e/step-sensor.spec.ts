import { test, expect } from '@playwright/test'

// The hardware step counter exists only in the Android app, so these tests run
// the rule that turns its running total into the steps of each day.

type Reading = { steps: number; bootAt: number }
type State = { date: string; steps: number; lastCount: number; bootAt: number; at?: number; pastDays?: { date: string; steps: number }[] }

async function advance(page: import('@playwright/test').Page, prev: State | null, reading: Reading, time: string): Promise<State> {
  return page.evaluate(async ({ prev, reading, now }) => {
    const mod = await import('/src/lib/stepSensor.ts')
    return mod.advanceSensorSteps(prev, reading, now)
  }, { prev, reading, now: at(time) })
}

const BOOT = 1_766_000_000_000
const at = (time: string) => new Date(`${time}:00+08:00`).getTime()

test.use({ timezoneId: 'Asia/Singapore' })

test.beforeEach(async ({ page }) => {
  await page.goto('/settings')
})

test('the first read starts the count at 0, then each read adds its difference', async ({ page }) => {
  const first = await advance(page, null, { steps: 52_000, bootAt: BOOT }, '2026-12-21T09:00')
  expect(first).toMatchObject({ date: '2026-12-21', steps: 0, lastCount: 52_000, bootAt: BOOT })
  const second = await advance(page, first, { steps: 53_250, bootAt: BOOT + 40 }, '2026-12-21T10:00')
  expect(second.steps).toBe(1_250)
  expect(second.lastCount).toBe(53_250)
})

test('the steps with the app closed overnight go mostly to the day before', async ({ page }) => {
  // The last read was at 09:00, and the player walked the rest of the day.
  const before: State = { date: '2026-12-20', steps: 1_000, lastCount: 60_000, bootAt: BOOT, at: at('2026-12-20T09:00') }
  const morning = await advance(page, before, { steps: 69_133, bootAt: BOOT }, '2026-12-21T08:11')
  expect(morning.date).toBe('2026-12-21')
  expect(morning.steps).toBeLessThan(1_000)
  expect(morning.pastDays).toHaveLength(1)
  expect(morning.pastDays![0].date).toBe('2026-12-20')
  // Every step counts one time.
  expect(morning.pastDays![0].steps + morning.steps).toBe(1_000 + 9_133)

  // The next read of the day adds to today only.
  const later = await advance(page, morning, { steps: 69_633, bootAt: BOOT }, '2026-12-21T09:00')
  expect(later.steps).toBe(morning.steps + 500)
  expect(later.pastDays).toEqual(morning.pastDays)
})

test('a gap of some days shares the steps over each day', async ({ page }) => {
  const before: State = { date: '2026-12-18', steps: 0, lastCount: 10_000, bootAt: BOOT, at: at('2026-12-18T07:00') }
  const after = await advance(page, before, { steps: 40_000, bootAt: BOOT }, '2026-12-20T23:00')
  expect(after.pastDays!.map((d) => d.date)).toEqual(['2026-12-18', '2026-12-19'])
  const all = [...after.pastDays!.map((d) => d.steps), after.steps]
  expect(all.reduce((a, b) => a + b)).toBe(30_000)
  for (const steps of all) expect(Math.abs(steps - 10_000)).toBeLessThan(300)
})

test('a state from an older build, without the time of the read, still splits the night', async ({ page }) => {
  const before: State = { date: '2026-12-20', steps: 2_000, lastCount: 60_000, bootAt: BOOT }
  const morning = await advance(page, before, { steps: 69_133, bootAt: BOOT }, '2026-12-21T08:11')
  expect(morning.steps).toBeLessThan(1_500)
  expect(morning.pastDays![0].steps + morning.steps).toBe(11_133)
})

test('steps after a restart of the phone this morning are all of today', async ({ page }) => {
  const before: State = { date: '2026-12-20', steps: 5_000, lastCount: 60_000, bootAt: BOOT, at: at('2026-12-20T18:00') }
  const after = await advance(page, before, { steps: 700, bootAt: at('2026-12-21T07:00') }, '2026-12-21T08:11')
  expect(after.steps).toBe(700)
  expect(after.pastDays).toEqual([{ date: '2026-12-20', steps: 5_000 }])
})

test('a restart of the phone counts the steps after it, and never a negative count', async ({ page }) => {
  const before: State = { date: '2026-12-21', steps: 3_000, lastCount: 70_000, bootAt: BOOT }
  const after = await advance(page, before, { steps: 900, bootAt: BOOT + 5 * 3_600_000 }, '2026-12-21T12:00')
  expect(after.steps).toBe(3_900)
  expect(after.lastCount).toBe(900)
})

test('the browser has no step sensor, so Settings shows no switch for it', async ({ page }) => {
  await expect(page.getByText('Count steps with the step sensor')).toHaveCount(0)
})
