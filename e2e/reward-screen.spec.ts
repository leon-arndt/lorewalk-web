import { test, expect, type Page } from '@playwright/test'
import { seedProfile } from './profile-seed'

// The reveal runs on timers, about 2 seconds in all. With every worker drawing
// the WebGL map in software, a long task on the main thread can hold those
// timers for several seconds, and the default 5 seconds then fail at random.
const reveal = expect.configure({ timeout: 20_000 })
test.describe.configure({ timeout: 60_000 })

// Stops the page's clock. The clock moves on while the call travels, so a time
// that is already past is tried again.
async function pauseClock(page: Page) {
  for (;;) {
    const now = await page.evaluate(() => Date.now())
    try {
      await page.clock.pauseAt(now + 50)
      return
    } catch (e) {
      if (!String(e).includes('past')) throw e
    }
  }
}

// Moves the paused clock on in small steps. React starts its timers in effects,
// a task after the event, so each step gives the page a real moment to run them.
async function stepClock(page: Page, ms: number) {
  for (let t = 0; t < ms; t += 50) await page.clock.runFor(50)
}

test('the reward screen closes on a tap almost anywhere, after its reveal', async ({ page }) => {
  await seedProfile(page, { pendingStreakChest: true, streakDays: 7 })
  await page.goto('/profile')
  await page.getByText('Tap to open your reward chest').click()
  const title = page.getByRole('heading', { name: 'Perfect Week!' })
  await reveal(title).toBeVisible()
  await reveal(page.getByText('Tap anywhere to continue')).toBeVisible()
  // The Collect button starts to pulse when every reward is in.
  await reveal(page.locator('.reward-collect-ready')).toBeVisible()
  await title.click()
  await expect(title).toBeHidden()
})

test('an expedition shows each level-up as a creature tile, and a tap skips the reveal', async ({ page }) => {
  const past = new Date(Date.now() - 3600e3).toISOString()
  const cat = (id: string, species: string) => ({
    id, species, emoji: '🐈', creatureType: 'stray', poiOriginId: 'p', poiOriginName: 'P', poiCategory: 'religious',
    hatchedAt: past, level: 1, xp: 99,
  })
  await seedProfile(page, {
    hatchedCreatures: [cat('tux', 'Tuxedo Cat'), { ...cat('blk', 'Black Cat'), nickname: 'Midnight' }, cat('fat', 'Fat Cat'), cat('org', 'Orange Cat')],
    squads: [
      { id: 'squad-1', name: 'Squad 1', slots: ['tux', 'blk', 'fat', 'org'], expedition: { poiId: 'x', poiName: 'Sultan Mosque', poiCategory: 'religious', lat: 1.3, lon: 103.8, startedAt: past, returnsAt: past } },
      { id: 'squad-2', name: 'Squad 2', slots: [null, null, null, null], expedition: null },
      { id: 'squad-3', name: 'Squad 3', slots: [null, null, null, null], expedition: null },
    ],
    activeSquadId: 'squad-2',
  })
  // Count the buzzes and the chime fetches, since a headless browser plays nothing.
  await page.addInitScript(() => {
    const w = window as unknown as { _buzzes: number }
    w._buzzes = 0
    navigator.vibrate = () => { w._buzzes++; return true }
  })
  const chime = page.waitForRequest(/creature-level-up\.mp3/)
  // The skip is a matter of page time, so the test steps the page's clock
  // itself: a stall of the main thread cannot then pass for a slow reveal.
  await page.clock.install()
  await page.goto('/squads')
  const collect = page.getByRole('button', { name: /collect reward/i })
  await collect.waitFor()
  await pauseClock(page)
  await collect.click()
  const heading = page.getByRole('heading', { name: 'Expedition complete!' })
  await reveal(heading).toBeVisible()
  // The innermost box around the title is the reward card.
  const card = page.locator('div').filter({ has: heading }).last()

  // A tap after the guard and before the reveal ends plays the rest at once.
  // The tap goes to the scrim at once: a locator click waits for the card to settle.
  await stepClock(page, 650)
  await expect(page.locator('.reward-collect-ready')).toHaveCount(0)
  await page.mouse.click(8, 8)
  // A creature flips 0.35 s after its tile lands, also at skip speed, so the last
  // one flips about 0.65 s after the tap. Without the skip, the first one flips
  // about 0.8 s after it.
  await stepClock(page, 750)
  await expect(heading).toBeVisible()
  await expect(card.getByText('Level Up!')).toBeVisible()
  await expect(card.getByText('Tuxedo Cat', { exact: true })).toBeVisible()
  await expect(card.getByText('Midnight', { exact: true })).toBeVisible()
  await expect(card.getByText(/^Lvl [2-9]$/)).toHaveCount(4)
  await page.clock.resume()
  await chime
  // One buzz for each creature, also across the skip.
  await reveal.poll(() => page.evaluate(() => (window as unknown as { _buzzes: number })._buzzes)).toBe(4)

  await reveal(page.locator('.reward-collect-ready')).toBeVisible()
  await heading.click()
  await expect(heading).toBeHidden()
})

test('a player level-up plays the fanfare and buzzes', async ({ page }) => {
  const past = new Date(Date.now() - 3600e3).toISOString()
  await page.addInitScript(() => {
    const w = window as unknown as { _buzzes: number }
    w._buzzes = 0
    navigator.vibrate = () => { w._buzzes++; return true }
  })
  await seedProfile(page, {
    xp: 99999,
    hatchedCreatures: [{ id: 'tux', species: 'Tuxedo Cat', emoji: '🐈', creatureType: 'stray', poiOriginId: 'p', poiOriginName: 'P', poiCategory: 'religious', hatchedAt: past, level: 1, xp: 0 }],
    squads: [
      { id: 'squad-1', name: 'Squad 1', slots: ['tux', null, null, null], expedition: { poiId: 'x', poiName: 'Sultan Mosque', poiCategory: 'religious', lat: 1.3, lon: 103.8, startedAt: past, returnsAt: past } },
      { id: 'squad-2', name: 'Squad 2', slots: [null, null, null, null], expedition: null },
      { id: 'squad-3', name: 'Squad 3', slots: [null, null, null, null], expedition: null },
    ],
    activeSquadId: 'squad-2',
  })
  let fanfareAsked = false
  page.on('request', (r) => { if (/\/level-up\.mp3/.test(r.url())) fanfareAsked = true })
  await page.goto('/squads')
  await page.getByRole('button', { name: /collect reward/i }).click()
  // The player's level-up waits below the reward screen, then plays when it closes.
  const heading = page.getByRole('heading', { name: 'Expedition complete!' })
  await reveal(page.locator('.reward-collect-ready')).toBeVisible()
  expect(fanfareAsked).toBe(false)
  const fanfare = page.waitForRequest(/\/level-up\.mp3/)
  await heading.click()
  await expect(heading).toBeHidden()
  await fanfare
  await reveal.poll(() => page.evaluate(() => (window as unknown as { _buzzes: number })._buzzes)).toBeGreaterThan(0)
})
