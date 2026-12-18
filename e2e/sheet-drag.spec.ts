import { test, expect, type Page } from '@playwright/test'
import { seedProfile } from './profile-seed'

// The grab bar on top of a bottom sheet: a drag down closes the sheet, and a
// drag up opens a long sheet to the full screen height.
test.use({ viewport: { width: 390, height: 760 } })

const CREATURE = {
  id: 'creature-1',
  species: 'Kampung Chicken',
  emoji: '🐔',
  creatureType: 'heritage',
  poiOriginId: 'poi-test',
  poiOriginName: 'Test Shrine',
  poiCategory: 'heritage',
  tier: 'common',
  level: 1,
  xp: 0,
  hatchedAt: new Date().toISOString(),
}

const VISITS = Array.from({ length: 40 }, (_, i) => ({
  poiId: `poi-${i}`,
  poiName: `Test Place ${i}`,
  poiCategory: 'heritage',
  visitedAt: new Date(Date.now() - i * 3_600_000).toISOString(),
  xpEarned: 10,
}))

async function dragHandle(page: Page, dy: number) {
  const box = (await page.getByTestId('sheet-handle').boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(x, y + (dy * i) / 10)
  await page.waitForTimeout(100)
  await page.mouse.up()
}

test('a drag down on the grab bar closes the creature sheet', async ({ page }) => {
  await seedProfile(page, { hatchedCreatures: [CREATURE] })
  await page.goto('/creatures')
  await page.getByText('Kampung Chicken').click()
  const release = page.getByRole('button', { name: /release/i })
  await expect(release).toBeVisible()

  // A short drag snaps back.
  await dragHandle(page, 30)
  await page.waitForTimeout(500)
  await expect(release).toBeVisible()

  await dragHandle(page, 200)
  await expect(release).toBeHidden()
})

test('a drag up on the grab bar opens a long sheet to the full height', async ({ page }) => {
  await seedProfile(page, { visitHistory: VISITS })
  await page.goto('/profile')
  await page.getByRole('button', { name: 'See all (40)' }).click()
  const handle = page.getByTestId('sheet-handle')
  await expect(handle).toBeVisible()
  await page.waitForTimeout(600)
  const before = (await handle.boundingBox())!.y

  await dragHandle(page, -150)
  await page.waitForTimeout(700)
  const after = (await handle.boundingBox())!.y
  expect(after).toBeLessThan(before - 40)

  // A drag down from the full height shrinks the sheet, a second one closes it.
  await dragHandle(page, 120)
  await page.waitForTimeout(700)
  expect((await handle.boundingBox())!.y).toBeGreaterThan(after + 40)
  await dragHandle(page, 200)
  await expect(handle).toBeHidden()
})
