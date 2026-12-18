import { test, expect, type Page } from '@playwright/test'
import { makeProfile } from './profile-seed'

// Notifications: one switch in Settings allows them on the device, and a
// switch for each type of notice works only while it is on. A browser shows a
// notice only while the page is in the background.
test.use({ viewport: { width: 390, height: 844 } })

const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }

async function open(page: Page, path: string, overrides: Record<string, unknown> = {}, choice?: 'on') {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  await page.addInitScript(({ p, choice }) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('lorewalk_profile', JSON.stringify(p))
      localStorage.setItem('lorewalk.connectionMode', 'offline')
      if (choice) localStorage.setItem('lorewalk.notifications', choice)
      sessionStorage.setItem('seeded', '1')
    }
  }, { p: makeProfile(overrides), choice })
  await page.goto(path)
}

const profile = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!))
const allow = (page: Page) => page.getByRole('switch', { name: 'Allow notifications' })
const trips = (page: Page) => page.getByRole('switch', { name: 'Trips home' })

test.describe('with the permission', () => {
  test.use({ permissions: ['notifications'] })

  test('the player turns notifications on, picks the types, and turns them off', async ({ page }) => {
    await open(page, '/settings')
    await expect(allow(page)).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByText('Turn this on to hear when your creatures come home.')).toBeVisible()
    await expect(trips(page)).toBeDisabled()

    await allow(page).click()
    await expect(allow(page)).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByText(/^On\. In a browser/)).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('lorewalk.notifications'))).toBe('on')

    // Trips home is on by default. The player turns it off.
    await expect(trips(page)).toBeEnabled()
    await expect(trips(page)).toHaveAttribute('aria-checked', 'true')
    await trips(page).click()
    await expect(trips(page)).toHaveAttribute('aria-checked', 'false')
    expect((await profile(page)).tripNotifications).toBe(false)

    await allow(page).click()
    await expect(allow(page)).toHaveAttribute('aria-checked', 'false')
    await expect(trips(page)).toBeDisabled()
    expect(await page.evaluate(() => localStorage.getItem('lorewalk.notifications'))).toBe('off')
  })

  test('a squad that comes home while the page is in the background sends a notice', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>
      const Real = window.Notification
      const notices: { title: string; body?: string }[] = []
      function Recorder(title: string, options?: NotificationOptions) { notices.push({ title, body: options?.body }) }
      Object.defineProperty(Recorder, 'permission', { get: () => Real.permission })
      ;(Recorder as unknown as { requestPermission: unknown }).requestPermission = Real.requestPermission.bind(Real)
      w.Notification = Recorder
      w.__notices = notices
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (w.__hidden ? 'hidden' : 'visible') })
    })
    const now = Date.now()
    await open(page, '/settings', {
      hatchedCreatures: [{
        id: 'c1', species: 'Kampung Chicken', emoji: '🐔', creatureType: 'heritage', poiOriginId: 'x', poiOriginName: 'X',
        poiCategory: 'heritage', hatchedAt: new Date(now).toISOString(), level: 1, xp: 0,
      }],
      squads: [
        { id: 'squad-1', name: 'Squad Alpha', slots: ['c1', null, null, null], expedition: {
          poiId: 'sg-001', poiName: 'Merlion Park', poiCategory: 'landmark', lat: 1.286, lon: 103.85419,
          startedAt: new Date(now - 60_000).toISOString(), returnsAt: new Date(now + 6_000).toISOString(),
        } },
        { id: 'squad-2', name: 'Squad Beta', slots: [null, null, null, null], expedition: null },
        { id: 'squad-3', name: 'Squad Gamma', slots: [null, null, null, null], expedition: null },
      ],
    }, 'on')
    await page.evaluate(() => { (window as unknown as Record<string, unknown>).__hidden = true })
    await expect.poll(() => page.evaluate(() => (window as unknown as { __notices: unknown[] }).__notices), { timeout: 15_000 })
      .toEqual([{ title: 'Your creatures are home', body: 'Squad Alpha is back from Merlion Park.' }])
  })
})

test('a player who blocks notifications sees how to allow them again', async ({ page }) => {
  await page.addInitScript(() => { Notification.requestPermission = async () => 'denied' })
  await open(page, '/settings')
  await allow(page).click()
  await expect(page.getByText(/^Blocked\. Allow notifications for Lorewalk/)).toBeVisible()
  await expect(allow(page)).toHaveAttribute('aria-checked', 'false')
  await expect(trips(page)).toBeDisabled()
})

test('the daily nudge skips a day with a check-in and comes at 18:00', async ({ page }) => {
  await open(page, '/settings')
  const plan = await page.evaluate(async () => {
    // The dev server serves the module, so the test runs the game's own rule.
    const path = '/src/lib/notifications.ts'
    const { planNotices } = await import(path)
    const noon = new Date(); noon.setHours(12, 0, 0, 0)
    const p = { ...JSON.parse(localStorage.getItem('lorewalk_profile')!), tripNotifications: false, dailyMotivationNotifications: true }
    const t = (key: string) => key
    const visited = { ...p, visitHistory: [{ poiId: 'a', poiName: 'A', poiCategory: 'nature', xpEarned: 5, visitedAt: noon.toISOString() }] }
    const fmt = (list: { at: number }[]) => list.map((n) => { const d = new Date(n.at); return `${d.getDate()} ${d.getHours()}:${d.getMinutes()}` })
    return { fresh: fmt(planNotices(p, t, noon.getTime())), visited: fmt(planNotices(visited, t, noon.getTime())) }
  })
  const day = (offset: number) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + offset); return `${d.getDate()} 18:0` }
  expect(plan.fresh).toEqual([day(0), day(1), day(2)])
  expect(plan.visited).toEqual([day(1), day(2), day(3)])
})
