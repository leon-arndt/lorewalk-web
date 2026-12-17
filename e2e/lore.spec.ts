import { test, expect, type Page } from '@playwright/test'
import { makeProfile } from './profile-seed'
import { LORE_STORIES } from '../src/data/lore'
import { SINGAPORE_POIS } from '../src/data/singapore-pois'

// Lost Lore: creatures search a landmark near the player for its story, and
// bring home a lore card. No battle, no fail, and no search at a place of
// worship. The player stands at Fort Canning, unless a test moves them.
const HERE = { latitude: 1.2935, longitude: 103.8455 }
test.use({ viewport: { width: 390, height: 760 }, geolocation: HERE, permissions: ['geolocation'] })

const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }

async function open(page: Page, overrides: Record<string, unknown> = {}) {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  await page.addInitScript((p) => {
    // Seed once: a reload keeps what the game saved.
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('lorewalk_profile', JSON.stringify(p))
      localStorage.setItem('lorewalk.connectionMode', 'offline')
      sessionStorage.setItem('seeded', '1')
    }
  }, makeProfile(overrides))
  await page.goto('/')
}

function metres(a: { lat: number; lon: number }, b: { latitude: number; longitude: number }) {
  return Math.hypot((a.lat - b.latitude) * 110_574, (a.lon - b.longitude) * 111_290)
}

const profile = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!))

function creature(id: string, level: number) {
  return {
    id, species: 'Kampung Chicken', emoji: '🐔', creatureType: 'heritage', poiOriginId: 'poi-test',
    poiOriginName: 'Test', poiCategory: 'heritage', hatchedAt: new Date().toISOString(), level, xp: 0,
  }
}

// The Asian Civilisations Museum: a Museums & Arts landmark, so a search needs 20 power.
function museumNode(extra: Record<string, unknown> = {}) {
  return {
    id: 'ln-1', poiId: 'sg-016', poiName: 'Asian Civilisations Museum', poiCategory: 'arts',
    lat: 1.28745, lon: 103.85149, difficulty: 20, spawnedAt: new Date().toISOString(),
    expedition: null, clearedUntil: null, ...extra,
  }
}

async function tapNode(page: Page, id: string) {
  const marker = page.locator(`[data-lore-node="${id}"]`)
  await expect(marker).toBeAttached({ timeout: 15_000 })
  // The marker can be off the screen, so the test sends the click to it directly.
  await marker.dispatchEvent('click')
}

test('lore appears at landmarks near the player, never at a place of worship', async ({ page }) => {
  await open(page)
  await expect.poll(async () => (await profile(page)).shrineNodes.length, { timeout: 15_000 }).toBe(8)
  const nodes: { poiCategory: string; lat: number; lon: number }[] = (await profile(page)).shrineNodes
  for (const n of nodes) {
    expect(n.poiCategory).not.toBe('religious')
    expect(metres(n, HERE)).toBeLessThan(5_100)
  }
})

test.describe('in the heartlands', () => {
  const SENGKANG = { latitude: 1.3917, longitude: 103.8950 }
  test.use({ geolocation: SENGKANG })

  test('a player in Sengkang finds lore in Sengkang, and an island-wide node far away goes', async ({ page }) => {
    const far = museumNode({ id: 'far-1' })
    await open(page, { shrineNodes: [far] })
    // The seeded node is there at the start, so wait for the sync to replace it.
    await expect.poll(async () => (await profile(page)).shrineNodes.map((n: { id: string }) => n.id), { timeout: 15_000 }).not.toContain('far-1')
    const nodes: { id: string; poiId: string; lat: number; lon: number }[] = (await profile(page)).shrineNodes
    expect(nodes.length).toBeGreaterThan(0)
    for (const n of nodes) expect(metres(n, SENGKANG)).toBeLessThan(5_100)
    // Sengkang Riverside Park and Sengkang Sculpture Park are the nearest lore.
    expect(nodes.map((n) => n.poiId)).toEqual(expect.arrayContaining(['sg-118', 'sg-119']))
  })
})

test('a guardian shrine from an older build at a place of worship goes away, unless creatures are on the way', async ({ page }) => {
  const temple = { ...museumNode(), id: 'old-1', poiId: 'sg-042', poiName: 'Sri Srinivasa Perumal Temple', poiCategory: 'religious', difficulty: 50 }
  const away = {
    ...temple, id: 'old-2', poiId: 'sg-040', poiName: 'Hajjah Fatimah Mosque',
    expedition: { creatureIds: ['c-1'], power: 5, startedAt: new Date().toISOString(), returnsAt: new Date(Date.now() + 3_600_000).toISOString() },
  }
  await open(page, { hatchedCreatures: [creature('c-1', 1)], shrineNodes: [temple, away] })
  await expect.poll(async () => (await profile(page)).shrineNodes.length, { timeout: 15_000 }).toBe(8)
  const ids: string[] = (await profile(page)).shrineNodes.map((n: { id: string }) => n.id)
  expect(ids).not.toContain('old-1')
  expect(ids).toContain('old-2')
})

test('a team without the power cannot set out, so a search never fails', async ({ page }) => {
  await open(page, { hatchedCreatures: [creature('c-1', 1), creature('c-2', 3)], shrineNodes: [museumNode()] })
  await tapNode(page, 'ln-1')
  await expect(page.getByText('Lost Lore', { exact: true })).toBeVisible()
  await expect(page.getByText(/\bbattle\b|guardian|defeat/i)).toHaveCount(0)
  await page.getByRole('button', { name: 'Search for lore' }).click()

  // A level 1 creature has 5 power, and the museum needs 20.
  await page.getByRole('button', { name: /Kampung Chicken/ }).first().click()
  const send = page.getByRole('button', { name: /Needs \d+ more power/ })
  await expect(send).toBeDisabled()

  await page.getByRole('button', { name: /Kampung Chicken/ }).nth(1).click()
  await page.getByRole('button', { name: /^Search - / }).click()
  await expect.poll(async () => (await profile(page)).shrineNodes.find((n: { id: string }) => n.id === 'ln-1')?.expedition?.power).toBe(20)
})

test('a search that returns brings home a lore card, and the profile shows it', async ({ page }) => {
  const past = new Date(Date.now() - 60_000).toISOString()
  const node = museumNode({
    expedition: { creatureIds: ['c-1'], power: 20, startedAt: past, returnsAt: past },
  })
  await open(page, { coins: 100, hatchedCreatures: [creature('c-1', 4)], shrineNodes: [node] })
  await tapNode(page, 'ln-1')
  await page.getByRole('button', { name: 'Bring the lore home' }).click()
  await expect(page.getByText('Lore found!')).toBeVisible()
  await expect(page.getByText('Asian Civilisations Museum: a new card on your profile')).toBeVisible()
  await expect(page.getByTestId('reward-story')).toHaveText(LORE_STORIES['sg-016'])

  const saved = await profile(page)
  expect(saved.loreCards.map((c: { poiId: string }) => c.poiId)).toEqual(['sg-016'])
  expect(saved.coins).toBeGreaterThanOrEqual(140)
  expect(saved.shrineNodes.find((n: { id: string }) => n.id === 'ln-1').clearedUntil).toBeTruthy()

  await page.goto('/profile')
  const section = page.getByTestId('lore-section')
  await section.scrollIntoViewIfNeeded()
  const card = section.getByTestId('lore-card')
  await expect(card).toHaveCount(1)
  await card.getByRole('button').click()
  await expect(card.getByTestId('lore-story')).toHaveText(LORE_STORIES['sg-016'])
})

test('every landmark that holds lore has a story of its own', () => {
  const lore = SINGAPORE_POIS.filter((p) => ['arts', 'food', 'nature', 'landmark', 'heritage'].includes(p.category))
  expect(lore.length).toBe(121)
  for (const poi of lore) {
    const story = LORE_STORIES[poi.id]
    expect(story, poi.id).toBeTruthy()
    expect(story, poi.id).not.toBe(poi.description)
    expect(story, poi.id).not.toContain('\u2014')
  }
  expect(Object.keys(LORE_STORIES).sort()).toEqual(lore.map((p) => p.id).sort())
})
