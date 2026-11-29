import { test, expect } from '@playwright/test'
import { seedProfile } from './profile-seed'

test('the reward screen closes on a tap almost anywhere, after its reveal', async ({ page }) => {
  await seedProfile(page, { pendingStreakChest: true, streakDays: 7 })
  await page.goto('/profile')
  await page.getByText('Tap to open your reward chest').click()
  const title = page.getByRole('heading', { name: 'Perfect Week!' })
  await expect(title).toBeVisible()
  await expect(page.getByText('Tap anywhere to continue')).toBeVisible()
  // The Collect button starts to pulse when every reward is in.
  await expect(page.locator('.reward-collect-ready')).toBeVisible()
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
  await page.goto('/squads')
  await page.getByRole('button', { name: /collect reward/i }).click()
  const heading = page.getByRole('heading', { name: 'Expedition complete!' })
  await expect(heading).toBeVisible()
  // The innermost box around the title is the reward card.
  const card = page.locator('div').filter({ has: heading }).last()

  // A tap after the guard and before the reveal ends plays the rest at once.
  // The tap goes to the scrim at once: a locator click waits for the card to settle.
  await page.waitForTimeout(700)
  await expect(page.locator('.reward-collect-ready')).toHaveCount(0)
  await page.mouse.click(8, 8)
  await expect(heading).toBeVisible()
  await expect(card.getByText('Level Up!')).toBeVisible()
  await expect(card.getByText('Tuxedo Cat', { exact: true })).toBeVisible()
  await expect(card.getByText('Midnight', { exact: true })).toBeVisible()
  await expect(card.getByText(/^Lvl [2-9]$/)).toHaveCount(4, { timeout: 1500 })
  await chime
  // One buzz for each creature, also across the skip.
  await expect.poll(() => page.evaluate(() => (window as unknown as { _buzzes: number })._buzzes)).toBe(4)

  await expect(page.locator('.reward-collect-ready')).toBeVisible()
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
  await expect(page.locator('.reward-collect-ready')).toBeVisible()
  expect(fanfareAsked).toBe(false)
  const fanfare = page.waitForRequest(/\/level-up\.mp3/)
  await heading.click()
  await expect(heading).toBeHidden()
  await fanfare
  await expect.poll(() => page.evaluate(() => (window as unknown as { _buzzes: number })._buzzes)).toBeGreaterThan(0)
})
