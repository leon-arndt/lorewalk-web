import { test, expect, type Page } from '@playwright/test'
import { makeProfile } from './profile-seed'

// The imported places: markers and spots, food at hawker centres, daily finds,
// and the trail of the week. The player stands at Fort Canning. The test
// serves a tiny map style, so it needs no tile server.
const HERE = { latitude: 1.2935, longitude: 103.8455 }
test.use({ viewport: { width: 390, height: 760 }, geolocation: HERE, permissions: ['geolocation'] })

const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }

interface TestWindow {
  _map: {
    jumpTo: (o: { center: [number, number]; pitch: number; zoom: number }) => void
    project: (p: [number, number]) => { x: number; y: number }
  }
  _ambience: (o: { hour?: number; rain?: number; cloud?: number } | null) => void
}

async function open(page: Page, overrides: Record<string, unknown> = {}) {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  await page.addInitScript((p) => {
    localStorage.setItem('lorewalk_profile', JSON.stringify(p))
    localStorage.setItem('lorewalk.connectionMode', 'offline')
  }, makeProfile(overrides))
  await page.goto('/')
  await page.waitForFunction(() => '_ambience' in window)
  // A fixed noon without rain, so the test does not depend on the real sky.
  await page.evaluate(() => (window as unknown as TestWindow)._ambience({ hour: 12, rain: 0, cloud: 0 }))
}

const profile = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!))

function metres(a: { lat: number; lon: number }, b: { latitude: number; longitude: number }) {
  return Math.hypot((a.lat - b.latitude) * 110_574, (a.lon - b.longitude) * 111_290)
}

test('food nodes show at food spots near the player', async ({ page }) => {
  await open(page)
  await expect.poll(async () => (await profile(page)).foodNodes.length, { timeout: 15_000 }).toBeGreaterThan(0)
  const nodes: { poiId: string; lat: number; lon: number }[] = (await profile(page)).foodNodes
  expect(nodes.length).toBeLessThanOrEqual(5)
  for (const node of nodes) {
    expect(node.poiId).toMatch(/^(nea|osm)-/)
    expect(metres(node, HERE)).toBeLessThan(1600)
  }
})

const SNACKS = ['curry_bun', 'kacang_puteh', 'ice_cream_sandwich', 'muah_chee', 'kueh_tutu']

function creature(id: string, level: number) {
  return {
    id, species: 'Kampung Chicken', emoji: '🐔', creatureType: 'heritage', poiOriginId: 'poi-test',
    poiOriginName: 'Test Shrine', poiCategory: 'heritage', hatchedAt: new Date().toISOString(), level, xp: 0,
  }
}

// Five idle nodes of today with no snack, so no new node spawns. fn-0 is the nearest.
// They stand 550 m apart, because the focus snaps to a grid of about 110 m.
const CRABS = [0, 1, 2, 3, 4].map((i) => ({
  id: `fn-${i}`, foodId: 'chilli_crab', lat: HERE.latitude + i * 0.005, lon: HERE.longitude, poiId: `osm-test-${i}`,
  poiName: 'Test Kopitiam', poiCategory: 'landmark', spawnedAt: new Date().toISOString(),
}))

const foodIds = async (page: Page) => (await profile(page)).foodNodes.map((n: { foodId: string }) => n.foodId)

test('a new player whose creatures clear only a snack gets a snack at the nearest node', async ({ page }) => {
  await open(page, { hatchedCreatures: [creature('c-1', 1)], foodNodes: CRABS })
  await expect.poll(async () => SNACKS.includes((await foodIds(page))[0]), { timeout: 15_000 }).toBe(true)
  expect((await foodIds(page)).slice(1)).toEqual(Array(4).fill('chilli_crab'))
})

test('a player who clears more than a snack gets no snack from the rule', async ({ page }) => {
  await open(page, { hatchedCreatures: [creature('c-1', 1), creature('c-2', 1)], foodNodes: CRABS })
  await expect(page.locator('[data-food-node="fn-0"]')).toBeVisible({ timeout: 15_000 })
  expect(await foodIds(page)).toEqual(Array(5).fill('chilli_crab'))
})

test('a tap on a daily find gives its coins one time', async ({ page }) => {
  await open(page, { coins: 100 })
  const find = page.getByRole('button', { name: 'Find', exact: true }).first()
  await expect(find).toBeVisible({ timeout: 15_000 })
  const id = await find.getAttribute('data-find')
  // The marker can be off the screen, so the test sends the click to it directly.
  await find.dispatchEvent('click')
  await expect(page.getByText(/^You found /)).toBeVisible()
  await expect(page.locator(`[data-find="${id}"]`)).toHaveCount(0)
  const saved = await profile(page)
  expect(saved.coins).toBeGreaterThan(100)
  expect(saved.daily.finds).toEqual([id])
})

test('rain brings rain finds, and they leave with the rain', async ({ page }) => {
  await open(page)
  const rainFinds = page.getByRole('button', { name: 'Rain find' })
  await expect(page.getByRole('button', { name: 'Find', exact: true }).first()).toBeVisible({ timeout: 15_000 })
  await expect(rainFinds).toHaveCount(0)
  await page.evaluate(() => (window as unknown as TestWindow)._ambience({ hour: 12, rain: 1 }))
  await expect(rainFinds.first()).toBeVisible()
  await page.evaluate(() => (window as unknown as TestWindow)._ambience({ hour: 12, rain: 0 }))
  await expect(rainFinds).toHaveCount(0)
})

interface PlaceRow { id: string; lat: number; lon: number; tier: string; category: string; kind?: string }

// The place nearest to the player that passes the filter, so a test does not
// depend on one place.
function nearestPlace(page: Page, filter: { tier: string; kind?: string }) {
  return page.evaluate(async ({ here, filter }) => {
    const file = await (await fetch('/pois/sg-places.json')).json()
    const away = (p: PlaceRow) => Math.hypot(p.lat - here.latitude, p.lon - here.longitude)
    return (file.places as PlaceRow[])
      .filter((p) => p.tier === filter.tier && (!filter.kind || p.kind === filter.kind))
      .reduce((best, p) => (away(p) < away(best) ? p : best))
  }, { here: HERE, filter })
}

async function tapPlace(page: Page, place: PlaceRow) {
  // Look straight down at the place, so its pin is in the middle of the screen.
  await page.evaluate((m) => (window as unknown as TestWindow)._map.jumpTo({ center: [m.lon, m.lat], pitch: 0, zoom: 18 }), place)
  await expect.poll(async () => {
    const pt = await page.evaluate((m) => (window as unknown as TestWindow)._map.project([m.lon, m.lat]), place)
    await page.mouse.click(pt.x, pt.y)
    return (await profile(page)).visitHistory.length
  }, { timeout: 15_000 }).toBe(1)
}

test('a hawker centre is a Food place, and the visit records the category', async ({ page }) => {
  await open(page)
  const hawker = await nearestPlace(page, { tier: 'marker', kind: 'hawker' })
  expect(hawker.category).toBe('food')
  await tapPlace(page, hawker)
  const visit = (await profile(page)).visitHistory[0]
  expect(visit.poiId).toBe(hawker.id)
  expect(visit.poiCategory).toBe('food')
})

test('a tap on a marker checks in, and the visit records its tier', async ({ page }) => {
  await open(page)
  const marker = await nearestPlace(page, { tier: 'marker' })
  expect(marker).toBeTruthy()
  await tapPlace(page, marker)
  const visit = (await profile(page)).visitHistory[0]
  expect(visit.poiId).toBe(marker.id)
  expect(visit.tier).toBe('marker')
})

test('an arrival near several places shows one reward screen', async ({ page, context }) => {
  // Three places stand within 50 m of this point at the Victoria Theatre.
  const at = { latitude: 1.2884, longitude: 103.8516, accuracy: 5 }
  await context.setGeolocation(at)
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  await page.addInitScript((p) => {
    localStorage.setItem('lorewalk_profile', JSON.stringify(p))
    localStorage.setItem('lorewalk.connectionMode', 'online')
  }, makeProfile())
  await page.goto('/')

  await expect(page.getByText('Checked in!')).toBeVisible({ timeout: 15_000 })
  await expect.poll(async () => (await profile(page)).visitHistory.length).toBe(3)
  const visits: { poiName: string; xpEarned: number }[] = (await profile(page)).visitHistory
  for (const v of visits) await expect(page.getByText(v.poiName).last()).toBeVisible()
  const xp = visits.reduce((n, v) => n + v.xpEarned, 0)
  await expect(page.getByText(`+${xp} XP`)).toBeVisible()

  // One tap puts it away, and the next fixes at the same point open nothing.
  await page.waitForTimeout(700)
  // The button pulses without end, so it never counts as stable.
  await page.locator('.reward-collect-ready').click({ force: true })
  await expect(page.getByText('Checked in!')).toHaveCount(0)
  await context.setGeolocation({ ...at, latitude: at.latitude + 1e-5 })
  await page.waitForTimeout(1500)
  await expect(page.getByText('Checked in!')).toHaveCount(0)
  expect((await profile(page)).visitHistory.length).toBe(3)
})

test('the trail of the week chip opens a trail stop without a check-in', async ({ page }) => {
  await open(page)
  const chip = page.getByTestId('trail-chip')
  await expect(chip).toContainText('Trail of the week', { timeout: 15_000 })
  await expect(chip).toContainText('0/5')
  await chip.click()
  await expect(page.getByText('Trail stop')).toBeVisible()
  expect((await profile(page)).visitHistory.length).toBe(0)
})
