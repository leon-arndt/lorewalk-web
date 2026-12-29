import { test, expect } from '@playwright/test'
import { seedProfile } from './profile-seed'

// The app can stay in memory overnight. The step count of the day before must
// not show as today's, and it must not go into the profile as today's steps.
test.use({ timezoneId: 'Asia/Singapore' })

test('an app that stays open overnight starts the new day at 0 steps, also without a GPS fix', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-28T23:50:00+08:00') })
  await seedProfile(page, { dailySteps: { '2026-12-28': 9133 } })
  await page.addInitScript(() => {
    localStorage.setItem('lorewalk.steps', JSON.stringify({ steps: 9133, distanceM: 6959, date: '2026-12-28' }))
    localStorage.setItem('lorewalk.stepsApplied', JSON.stringify({ date: '2026-12-28', steps: 9133 }))
    // Indoors, no fix arrives in the morning.
    navigator.geolocation.watchPosition = () => 1
  })
  await page.goto('/')
  await expect(page.getByText('9,133 steps')).toBeVisible({ timeout: 20_000 })

  // The phone wakes up in the morning and the app comes back to the foreground.
  await page.clock.setSystemTime(new Date('2026-12-29T08:11:00+08:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.clock.runFor(2000)
  await expect(page.getByText('9,133 steps')).toHaveCount(0)
  await expect(page.getByText('0 steps', { exact: true })).toBeVisible()
  const daily = await page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!).dailySteps)
  expect(daily['2026-12-28']).toBe(9133)
  expect(daily['2026-12-29'] ?? 0).toBe(0)
})
