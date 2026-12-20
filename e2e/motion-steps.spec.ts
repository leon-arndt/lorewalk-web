import { test, expect, type Page } from '@playwright/test'
import { seedProfile } from './profile-seed'

// In a browser, the motion sensor counts the steps of a walk with the page open.
// A walk counts only after a steady rhythm, so a shake or a few bumps count nothing.

const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }

// Plays motion readings, one each `every` ms: the up and down of each footfall
// at `hz` steps a second, for `ms`, on top of gravity.
async function playMotion(page: Page, hz: number, ms: number, amplitude = 3, every = 20) {
  await page.evaluate(([hz, ms, amplitude, every]) => new Promise<void>((done) => {
    const start = performance.now()
    const timer = setInterval(() => {
      const t = (performance.now() - start) / 1000
      if (t * 1000 >= ms) { clearInterval(timer); done(); return }
      const z = 9.81 + amplitude * Math.sin(2 * Math.PI * hz * t)
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', {
        accelerationIncludingGravity: { x: 0.2, y: 0.1, z },
        interval: every,
      }))
    }, every)
  }), [hz, ms, amplitude, every] as const)
}

// The app is busy for a few seconds after it starts, and a busy page fires the
// timer of playMotion late. Wait until 1 second of timers runs on time.
async function waitUntilIdle(page: Page) {
  await page.evaluate(() => new Promise<void>((done) => {
    let last = performance.now()
    let onTime = 0
    const timer = setInterval(() => {
      const now = performance.now()
      onTime = now - last < 40 ? onTime + 1 : 0
      last = now
      if (onTime >= 50) { clearInterval(timer); done() }
    }, 20)
  }))
}

const motionSteps = (page: Page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem('lorewalk.motionSteps') ?? '{"steps":0}').steps as number)

// The readings play on the Settings page: the page covers the map, and the map
// stops drawing, so a slow test machine keeps the readings on time.
test.beforeEach(async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  await seedProfile(page, {})
  await page.goto('/settings')
  await waitUntilIdle(page)
})

test('a walk with the page open counts its steps', async ({ page }) => {
  // 1.8 steps a second for 5 seconds: about 9 steps.
  await playMotion(page, 1.8, 5000)
  const steps = await motionSteps(page)
  expect(steps).toBeGreaterThanOrEqual(7)
  expect(steps).toBeLessThanOrEqual(10)
  await page.goto('/')
  await expect(page.getByText(`${steps} steps`)).toBeVisible()
})

test('a soft walk indoors counts its steps, also with few readings', async ({ page }) => {
  // A phone in the hand during a slow walk moves about 1 m/s². A busy page gets
  // about 25 readings a second instead of 60.
  await playMotion(page, 1.8, 5000, 1.2, 40)
  const steps = await motionSteps(page)
  expect(steps).toBeGreaterThanOrEqual(7)
  expect(steps).toBeLessThanOrEqual(10)
})

test('a shake of the phone counts no steps', async ({ page }) => {
  // 8 shakes a second is faster than any walk.
  await playMotion(page, 8, 2000, 6)
  expect(await motionSteps(page)).toBe(0)
})

test('a few steps without a steady rhythm count nothing', async ({ page }) => {
  // About 3 steps, then the phone stays still.
  await playMotion(page, 1.8, 1600)
  await playMotion(page, 0.01, 2500, 0)
  expect(await motionSteps(page)).toBe(0)
})
