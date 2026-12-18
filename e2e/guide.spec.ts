import { test, expect, type Page } from '@playwright/test'
import { makeProfile } from './profile-seed'

// The first steps guide: a new player meets one part of the game at a time.
// The player stands at Fort Canning, with landmarks within 1 km.
const HERE = { latitude: 1.2935, longitude: 103.8455 }
test.use({ viewport: { width: 390, height: 760 }, geolocation: HERE, permissions: ['geolocation'] })

const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }

async function open(page: Page, profile: Record<string, unknown> | null) {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  await page.addInitScript((p) => {
    if (sessionStorage.getItem('seeded')) return
    if (p) localStorage.setItem('lorewalk_profile', JSON.stringify(p))
    localStorage.setItem('lorewalk.connectionMode', 'offline')
    sessionStorage.setItem('seeded', '1')
  }, profile)
  await page.goto('/')
  await page.waitForFunction(() => '_map' in window)
}

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!))
const card = (page: Page) => page.getByTestId('guide-card')

function creature(id: string, level: number) {
  return {
    id, species: 'Kampung Chicken', emoji: '🐔', creatureType: 'heritage', poiOriginId: 'poi-test',
    poiOriginName: 'Test', poiCategory: 'heritage', hatchedAt: new Date().toISOString(), level, xp: 0,
  }
}

const guide = (step: string, seen: string | null = step) => ({ step, seen, at: new Date().toISOString() })

test('a new player first meets the starter egg, and food, lore, and finds wait', async ({ page }) => {
  await open(page, null)
  await expect(card(page)).toHaveAttribute('data-guide-step', 'egg')
  await expect(card(page)).toContainText('Walk 100 steps')
  // The next stop is a landmark within 1 km, where a check-in already works.
  await expect(page.getByTestId('next-goal')).toBeVisible()
  // Give the syncs time to spawn food and lore: the map still shows none of them.
  await expect.poll(async () => (await saved(page)).foodNodes.length, { timeout: 15_000 }).toBeGreaterThan(0)
  await expect.poll(async () => (await saved(page)).shrineNodes.length, { timeout: 15_000 }).toBeGreaterThan(0)
  await expect(page.locator('[data-food-node]')).toHaveCount(0)
  await expect(page.locator('[data-lore-node]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Find', exact: true })).toHaveCount(0)
  await expect(page.getByTestId('trail-chip')).toHaveCount(0)

  await card(page).getByRole('button', { name: 'Got it' }).click()
  await expect(card(page)).toHaveCount(0)
  expect((await saved(page)).guide).toMatchObject({ step: 'egg', seen: 'egg' })
})

test('the guide waits for the player to close a card before it moves on', async ({ page }) => {
  await open(page, makeProfile({ hatchedCreatures: [creature('c-1', 1)], guide: guide('egg', null) }))
  await expect(card(page)).toHaveAttribute('data-guide-step', 'egg')
  await card(page).getByRole('button', { name: 'Got it' }).click()
  await expect(card(page)).toHaveAttribute('data-guide-step', 'food')
})

test('the first creature opens food, and the next stop leads to a dish', async ({ page }) => {
  await open(page, makeProfile({ hatchedCreatures: [creature('c-1', 1)], guide: guide('egg') }))
  await expect(card(page)).toHaveAttribute('data-guide-step', 'food')
  await expect(page.locator('[data-food-node]').first()).toBeAttached({ timeout: 15_000 })
  await expect(page.getByTestId('next-goal')).toContainText('Fetch ')
  await expect(page.locator('[data-lore-node]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Find', exact: true })).toHaveCount(0)

  // The next stop opens the panel of the dish.
  await card(page).getByRole('button', { name: 'Got it' }).click()
  await page.getByTestId('next-goal').click()
  await expect(page.getByRole('button', { name: 'Start expedition' })).toBeVisible()
  // The dish is one that the starter creature can fetch alone: a snack.
  await expect(page.getByText(/⚡ 5 power/)).toBeVisible()
})

test('the first food trip opens the places and the daily finds', async ({ page }) => {
  const past = new Date(Date.now() - 1000).toISOString()
  const later = new Date(Date.now() + 3_600_000).toISOString()
  const trip = {
    id: 'fn-1', foodId: 'curry_bun', lat: 1.2952, lon: 103.844, poiId: 'spot-1', poiName: 'Kopitiam', poiCategory: 'food',
    spawnedAt: past, expedition: { creatureIds: ['c-1'], startedAt: past, returnsAt: later, fromLat: HERE.latitude, fromLon: HERE.longitude },
  }
  await open(page, makeProfile({ hatchedCreatures: [creature('c-1', 1)], foodNodes: [trip], guide: guide('food') }))
  await expect(card(page)).toHaveAttribute('data-guide-step', 'places')
  await expect(card(page)).toContainText('within 50 m')
  await expect(page.getByRole('button', { name: 'Find', exact: true }).first()).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('[data-lore-node]')).toHaveCount(0)
})

test('the first food that comes home reminds the player to feed the creature', async ({ page }) => {
  const past = new Date(Date.now() - 60_000).toISOString()
  const home = {
    id: 'fn-1', foodId: 'curry_bun', lat: 1.2952, lon: 103.844, poiId: 'spot-1', poiName: 'Kopitiam', poiCategory: 'food',
    spawnedAt: past, expedition: { creatureIds: ['c-1'], startedAt: past, returnsAt: past, fromLat: HERE.latitude, fromLon: HERE.longitude },
  }
  await open(page, makeProfile({ hatchedCreatures: [creature('c-1', 1)], foodNodes: [home], guide: guide('places') }))
  // The tip waits until the reward screen of the food closes.
  const title = page.getByRole('heading', { name: 'Expedition Complete!' })
  await expect(title).toBeVisible({ timeout: 15_000 })
  await expect(card(page)).toHaveCount(0)
  await expect(page.getByText('Tap anywhere to continue')).toBeVisible({ timeout: 20_000 })
  await title.click()
  await expect(title).toBeHidden()

  await expect(card(page)).toHaveAttribute('data-guide-step', 'feed')
  await card(page).getByRole('button', { name: 'Feed now' }).click()
  await expect(page).toHaveURL(/\/creatures$/)
  await expect(page.getByText('Drag a food onto the creature')).toBeVisible()
  expect((await saved(page)).guide.fed).toBe(true)
})

test('the feed tip shows one time, and not to a player who knows the game', async ({ page }) => {
  const food = { id: 'food-1', foodId: 'kaya_toast', acquiredAt: new Date().toISOString() }
  await open(page, makeProfile({ hatchedCreatures: [creature('c-1', 1)], foodInventory: [food], guide: guide('places') }))
  await expect(card(page)).toHaveAttribute('data-guide-step', 'feed')
  await card(page).getByRole('button', { name: 'Got it' }).click()
  await expect(card(page)).toHaveCount(0)
  await expect.poll(async () => (await saved(page)).guide.fed).toBe(true)
  await page.reload()
  await page.waitForFunction(() => '_map' in window)
  await expect(page.getByTestId('next-goal')).toBeVisible()
  await expect(card(page)).toHaveCount(0)
})

test('lore stays shut below 25 power', async ({ page }) => {
  await open(page, makeProfile({ hatchedCreatures: [creature('c-1', 4), creature('c-2', 4)], guide: guide('places') }))
  await expect.poll(async () => (await saved(page)).shrineNodes.length, { timeout: 15_000 }).toBeGreaterThan(0)
  await expect(page.locator('[data-lore-node]')).toHaveCount(0)
  await expect(card(page)).toHaveCount(0)
})

test('a creature with 25 power opens Lost Lore, and the next stop leads to a scroll', async ({ page }) => {
  await open(page, makeProfile({ hatchedCreatures: [creature('c-1', 5)], guide: guide('places') }))
  await expect(card(page)).toHaveAttribute('data-guide-step', 'lore')
  await expect(card(page)).toContainText('25 power')
  await expect(page.locator('[data-lore-node]').first()).toBeAttached({ timeout: 15_000 })
  await card(page).getByRole('button', { name: 'Got it' }).click()
  await expect(page.getByTestId('next-goal')).toContainText('Lore at')
  await page.getByTestId('next-goal').click()
  await expect(page.getByText('Lost Lore', { exact: true })).toBeVisible()
})

test('the first lore card points to the shop, and then the guide is over', async ({ page }) => {
  const card1 = { poiId: 'sg-016', poiName: 'Asian Civilisations Museum', poiCategory: 'arts', foundAt: new Date().toISOString() }
  await open(page, makeProfile({ hatchedCreatures: [creature('c-1', 5)], loreCards: [card1], guide: guide('lore') }))
  await expect(card(page)).toHaveAttribute('data-guide-step', 'shop')
  await expect(card(page)).toContainText('open the shop')
  await card(page).getByRole('button', { name: 'Got it' }).click()
  await expect.poll(async () => (await saved(page)).guide.step).toBe('done')
  await expect(card(page)).toHaveCount(0)
})

test('a save from before the guide skips it', async ({ page }) => {
  const food = { id: 'food-1', foodId: 'kaya_toast', acquiredAt: new Date().toISOString() }
  await open(page, makeProfile({ hatchedCreatures: [creature('c-1', 1)], foodInventory: [food] }))
  await expect.poll(async () => (await saved(page)).guide?.step).toBe('done')
  await expect(card(page)).toHaveCount(0)
})
