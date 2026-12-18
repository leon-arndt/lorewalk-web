import { test, expect, type Page } from '@playwright/test'
import { makeProfile } from './profile-seed'
import { SINGAPORE_POIS } from '../src/data/singapore-pois'

// The passport and "Meet me there". The player stands at Fort Canning in
// offline mode, so a tap on a pin stands in for a walk to the place.
const HERE = { latitude: 1.2935, longitude: 103.8455 }
test.use({ viewport: { width: 390, height: 760 }, geolocation: HERE, permissions: ['geolocation'] })

const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }

interface TestWindow {
  _map: {
    jumpTo: (o: { center: [number, number]; pitch: number; zoom: number }) => void
    project: (p: [number, number]) => { x: number; y: number }
  }
}

const MUSEUM = SINGAPORE_POIS.find((p) => p.id === 'sg-023')!   // National Museum of Singapore, Heritage

async function open(page: Page, path: string, overrides: Record<string, unknown> = {}) {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  await page.addInitScript((p) => {
    // Seed once: a reload keeps what the game saved.
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('lorewalk_profile', JSON.stringify(p))
      localStorage.setItem('lorewalk.connectionMode', 'offline')
      sessionStorage.setItem('seeded', '1')
    }
  }, makeProfile(overrides))
  await page.goto(path)
}

const profile = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!))
const visited = async (page: Page, poiId: string) =>
  (await profile(page)).visitHistory.some((v: { poiId: string }) => v.poiId === poiId)

function visit(poiId: string, category: string, daysAgo: number) {
  return {
    poiId, poiName: `Place ${poiId}`, poiCategory: category, xpEarned: 5,
    visitedAt: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
  }
}

function invite(extra: Record<string, unknown> = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    fromPlayerId: 'stub-1', fromName: 'Aria Tanaka', toPlayerId: 'test-player', toName: 'Test Player',
    poiId: MUSEUM.id, poiName: MUSEUM.name, poiCategory: 'heritage', lat: MUSEUM.lat, lon: MUSEUM.lon,
    sentAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    metAt: null, rewardedAt: null, ...extra,
  }
}

// Taps the pin of a landmark until `done` holds. A food or a find marker can
// stand on the pin, so the markers let the tap through to the map.
async function tapPoi(page: Page, poi: { lat: number; lon: number }, done: () => Promise<boolean>) {
  await page.waitForFunction(() => '_map' in window)
  await page.addStyleTag({ content: '.maplibregl-marker { pointer-events: none !important; }' })
  await page.evaluate((m) => (window as unknown as TestWindow)._map.jumpTo({ center: [m.lon, m.lat], pitch: 0, zoom: 18 }), poi)
  await expect.poll(async () => {
    if (await done()) return true
    const pt = await page.evaluate((m) => (window as unknown as TestWindow)._map.project([m.lon, m.lat]), poi)
    await page.mouse.click(pt.x, pt.y)
    return done()
  }, { timeout: 15_000 }).toBe(true)
}

test('a page of the passport pays out an egg and coins at 3 stamps, one time', async ({ page }) => {
  await open(page, '/profile', {
    visitHistory: [visit('h3', 'heritage', 1), visit('n1', 'nature', 2), visit('h2', 'heritage', 3), visit('h1', 'heritage', 4)],
  })
  const tile = page.getByTestId('passport-page-heritage')
  await expect(tile).toContainText('3 / 3')
  await expect(tile).toContainText('Reward')
  await expect(page.getByTestId('passport-page-nature')).toContainText('1 / 3')

  await tile.click()
  const sheet = page.getByTestId('passport-sheet')
  await expect(sheet.getByTestId('passport-stamp')).toHaveCount(3)
  await sheet.getByTestId('passport-claim').click()
  await expect(page.getByText('New egg to incubate')).toBeVisible()

  const saved = await profile(page)
  expect(saved.passportClaims).toEqual({ heritage: 1 })
  expect(saved.coins).toBe(520)
  expect(saved.eggs).toHaveLength(1)
  // The egg comes from the place of the third stamp.
  expect(saved.eggs[0].poiId).toBe('h3')
  expect(saved.eggs[0].poiCategory).toBe('heritage')
})

test('a passport reward waits while every egg slot is full', async ({ page }) => {
  const egg = (id: string) => ({
    id, poiId: 'x', poiName: 'X', poiCategory: 'nature', tier: 'common', stepsRequired: 100, stepsProgress: 0, acquiredAt: new Date().toISOString(),
  })
  await open(page, '/profile', {
    visitHistory: [visit('h1', 'heritage', 1), visit('h2', 'heritage', 2), visit('h3', 'heritage', 3)],
    eggs: [egg('e1'), egg('e2'), egg('e3')],
  })
  await page.getByTestId('passport-page-heritage').click()
  await expect(page.getByTestId('passport-claim')).toBeDisabled()
  await expect(page.getByText('Free an egg slot to claim this reward.')).toBeVisible()
})

test('a player invites a friend to a place they visited, and claims the reward when the friend meets it', async ({ page }) => {
  await open(page, '/', { visitHistory: [{ ...visit(MUSEUM.id, 'heritage', 1), poiName: MUSEUM.name, lat: MUSEUM.lat, lon: MUSEUM.lon }] })
  const button = page.getByTestId('invite-button')
  await tapPoi(page, MUSEUM, () => button.isVisible())
  await button.click()
  await page.getByTestId('invite-friend').filter({ hasText: 'Aria Tanaka' }).click()
  await expect(page.getByTestId('invite-note')).toContainText('Invite sent to Aria Tanaka')

  // A second invite for the same friend and place waits for the first one.
  await button.click()
  await page.getByTestId('invite-friend').filter({ hasText: 'Aria Tanaka' }).click()
  await expect(page.getByTestId('invite-note')).toContainText('already has an open invite')

  const sent = (await profile(page)).invitesOut
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ toName: 'Aria Tanaka', poiId: MUSEUM.id, metAt: null })

  await page.goto('/profile')
  const row = page.getByTestId('invite-row').filter({ hasText: 'To Aria Tanaka' })
  await expect(row).toContainText('6 days left')
  // Dev build: the test friend meets the invite.
  await row.getByRole('button', { name: 'met' }).click()
  await row.getByTestId('invite-claim').click()
  await expect(page.getByText('With Aria Tanaka at National Museum of Singapore')).toBeVisible()

  const saved = await profile(page)
  expect(saved.coins).toBe(530)
  expect(saved.eggs).toHaveLength(1)
  expect(saved.invitesOut[0].rewardedAt).toBeTruthy()
})

test('an invite shows as the next stop, and a check-in at its place meets it', async ({ page }) => {
  await open(page, '/', { invitesIn: [invite()] })
  await expect(page.getByTestId('next-goal')).toContainText('Meet Aria Tanaka: National Museum of Singapore', { timeout: 15_000 })

  await tapPoi(page, MUSEUM, () => visited(page, MUSEUM.id))
  await expect(page.getByText('With Aria Tanaka at National Museum of Singapore')).toBeVisible()

  const saved = await profile(page)
  expect(saved.invitesIn[0].metAt).toBeTruthy()
  expect(saved.coins).toBe(530)
  expect(saved.eggs.some((e: { poiId: string }) => e.poiId === MUSEUM.id)).toBe(true)
})

test('an invite to a place that the player visited before is met there too', async ({ page }) => {
  await open(page, '/', {
    invitesIn: [invite()],
    visitHistory: [{ ...visit(MUSEUM.id, 'heritage', 30), poiName: MUSEUM.name, lat: MUSEUM.lat, lon: MUSEUM.lon }],
  })
  await tapPoi(page, MUSEUM, async () => !!(await profile(page)).invitesIn[0].metAt)
  await expect(page.getByText('With Aria Tanaka at National Museum of Singapore')).toBeVisible()
  expect((await profile(page)).coins).toBe(530)
})

test('an expired invite pays nothing', async ({ page }) => {
  await open(page, '/', { invitesIn: [invite({ expiresAt: new Date(Date.now() - 1000).toISOString() })] })
  await tapPoi(page, MUSEUM, () => visited(page, MUSEUM.id))
  const saved = await profile(page)
  expect(saved.invitesIn[0].metAt).toBeNull()
  expect(saved.coins).toBe(500)
})
