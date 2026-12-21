import { test, expect, type Page } from '@playwright/test'
import { seedProfile } from './profile-seed'

const SPECIES = [
  ['Orange Cat', 'landmark'], ['Party Cat', 'arts'], ['Kampung Chicken', 'heritage'], ['Hornbill', 'nature'],
  ['Small-clawed Otter', 'nature'], ['Green Parrot', 'landmark'], ['Fishing Cat', 'nature'], ['Plantain Squirrel', 'landmark'],
  ['Banded Bullfrog', 'nature'], ['Common Palm Civet', 'heritage'], ['Black Cat', 'religious'], ['Long-tailed Macaque', 'nature'],
  ['House Crow', 'food'], ['Grey Cat', 'heritage'],
] as const

function creature(i: number) {
  const [species, poiCategory] = SPECIES[i % SPECIES.length]
  return {
    id: `c-${i}`, species, emoji: '🐱', poiOriginId: 'poi-test', poiOriginName: 'Test Garden', poiCategory,
    hatchedAt: new Date(Date.now() - i * 60_000).toISOString(), level: 1, xp: 0,
  }
}

type Spot = { id: string; x: number; y: number }
async function field(page: Page): Promise<{ frames: number; spots: Spot[] }> {
  return page.evaluate(() => (window as unknown as { _field: () => { frames: number; spots: Spot[] } })._field())
}

async function openField(page: Page) {
  await page.goto('/creatures')
  await page.getByRole('button', { name: 'Field', exact: true }).click()
  await expect(page.getByTestId('creature-field')).toBeVisible()
  await page.waitForFunction(() => {
    const f = (window as unknown as { _field?: () => { spots: unknown[] } })._field
    return !!f && f().spots.length > 0
  }, null, { timeout: 15_000 })
}

test('the field shows the creatures at home, and a tap opens one', async ({ page }) => {
  const creatures = [creature(0), creature(1), creature(2)]
  await seedProfile(page, { hatchedCreatures: creatures })
  await openField(page)
  await expect.poll(async () => (await field(page)).spots.length).toBe(3)
  await expect(page.getByText('Tap a creature to open it.')).toBeVisible()

  // The creatures wander, so tap where one stands now.
  const canvas = page.getByTestId('creature-field')
  await canvas.scrollIntoViewIfNeeded()
  await expect(async () => {
    const { spots } = await field(page)
    await canvas.click({ position: { x: spots[0].x, y: spots[0].y } })
    await expect(page.getByText(/Test Garden/)).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 10_000 })
})

test('a creature on a trip is away, and the field holds 12 at most', async ({ page }) => {
  const creatures = Array.from({ length: 16 }, (_, i) => creature(i))
  const squads = [
    { id: 'squad-1', name: 'Squad Alpha', slots: ['c-0', 'c-1', null, null], expedition: {
      poiId: 'poi-test', poiName: 'Test Garden', poiCategory: 'nature', lat: 1.29, lon: 103.85,
      startedAt: new Date().toISOString(), returnsAt: new Date(Date.now() + 600_000).toISOString(),
    } },
    { id: 'squad-2', name: 'Squad Beta', slots: [null, null, null, null], expedition: null },
    { id: 'squad-3', name: 'Squad Gamma', slots: [null, null, null, null], expedition: null },
  ]
  await seedProfile(page, { hatchedCreatures: creatures, squads })
  await openField(page)
  await expect(page.getByText('2 away on a trip')).toBeVisible()
  await expect(page.getByText('12 of 14 on the field')).toBeVisible()
  await expect.poll(async () => (await field(page)).spots.length).toBe(12)
  const ids = (await field(page)).spots.map((s) => s.id)
  expect(ids).not.toContain('c-0')
  expect(ids).not.toContain('c-1')
})

test('the field draws at 30 frames a second at most, and stops off the tab', async ({ page }) => {
  await seedProfile(page, { hatchedCreatures: Array.from({ length: 12 }, (_, i) => creature(i)) })
  await openField(page)
  const a = (await field(page)).frames
  await page.waitForTimeout(2000)
  const b = (await field(page)).frames
  expect(b - a).toBeLessThanOrEqual(64)
  expect(b - a).toBeGreaterThan(0)

  await page.getByRole('button', { name: 'Cards', exact: true }).click()
  await expect(page.getByTestId('creature-field')).toHaveCount(0)
})

test('the choice of view stays', async ({ page }) => {
  await seedProfile(page, { hatchedCreatures: [creature(0)] })
  await openField(page)
  await page.reload()
  await expect(page.getByTestId('creature-field')).toBeVisible()
})
