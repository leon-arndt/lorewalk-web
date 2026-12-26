import { test, expect } from '@playwright/test'
import { seedProfile } from './profile-seed'

function readyEgg(tier: 'common' | 'uncommon' | 'rare' | 'epic', isShiny = false) {
  return {
    id: `egg-${tier}`, poiId: 'poi-test', poiName: 'Test Garden', poiCategory: 'nature', tier,
    stepsRequired: 100, stepsProgress: 100, acquiredAt: new Date().toISOString(), isShiny,
  }
}

async function saved(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('lorewalk_profile')!)
    return { eggs: p.eggs.length, creatures: p.hatchedCreatures.length }
  })
}

async function hatch(page: import('@playwright/test').Page) {
  await page.goto('/creatures')
  await page.getByRole('button', { name: /tap to hatch/i }).click()
}

test('the egg wobbles and cracks before the creature shows', async ({ page }) => {
  await seedProfile(page, { eggs: [readyEgg('common')] })
  await hatch(page)
  const screen = page.getByTestId('hatch-screen')
  await expect(screen).toHaveAttribute('data-phase', 'egg')
  await expect(page.getByText('Hatched!')).toHaveCount(0)
  // The save waits for the shell, so the collection behind the egg gives nothing away.
  expect(await saved(page)).toEqual({ eggs: 1, creatures: 0 })
  await expect(screen).toHaveAttribute('data-phase', 'reveal', { timeout: 4_000 })
  await expect(page.getByText('Hatched!')).toBeVisible()
  expect(await saved(page)).toEqual({ eggs: 0, creatures: 1 })
  await expect(page.getByText('Rare find!')).toHaveCount(0)
})

test('a tap breaks the egg at once', async ({ page }) => {
  await seedProfile(page, { eggs: [readyEgg('epic')] })
  await hatch(page)
  const screen = page.getByTestId('hatch-screen')
  await expect(screen).toHaveAttribute('data-phase', 'egg')
  await screen.click()
  await expect(screen).toHaveAttribute('data-phase', 'reveal', { timeout: 500 })
})

test('a rare and an epic creature get their own stamp', async ({ page }) => {
  await seedProfile(page, { eggs: [readyEgg('rare'), readyEgg('epic')] })
  await page.goto('/creatures')
  await page.getByRole('button', { name: /tap to hatch/i }).first().click()
  await expect(page.getByTestId('hatch-screen')).toHaveAttribute('data-rarity', 'rare')
  await expect(page.getByText('Rare find!')).toBeVisible({ timeout: 5_000 })
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.getByRole('button', { name: /tap to hatch/i }).click()
  await expect(page.getByTestId('hatch-screen')).toHaveAttribute('data-rarity', 'epic')
  await expect(page.getByText('Epic find!')).toBeVisible({ timeout: 5_000 })
})

test('an uncommon creature gets its own stamp', async ({ page }) => {
  await seedProfile(page, { eggs: [readyEgg('uncommon')] })
  await hatch(page)
  await expect(page.getByTestId('hatch-screen')).toHaveAttribute('data-rarity', 'uncommon')
  await expect(page.getByText('Uncommon find!')).toBeVisible({ timeout: 5_000 })
})

test('every place type hatches every tier from its own list', async ({ page }) => {
  await page.goto('/')
  const gaps = await page.evaluate(async () => {
    const { CREATURES } = await import('/src/data/creatures.ts')
    const { TIER_STEPS } = await import('/src/lib/profile.ts')
    const missing: string[] = []
    for (const category of ['heritage', 'landmark', 'arts', 'religious', 'nature', 'food']) {
      for (const tier of Object.keys(TIER_STEPS)) {
        if (!CREATURES.some((c) => c.rarity === tier && (c.poiCategory === category || c.alsoIn?.includes(category)))) missing.push(`${category} ${tier}`)
      }
    }
    return missing
  })
  expect(gaps).toEqual([])
})

test('the step list shows the four tiers, and an older egg keeps its own count', async ({ page }) => {
  await seedProfile(page, { eggs: [{ ...readyEgg('rare'), stepsRequired: 1000, stepsProgress: 100 }] })
  await page.goto('/creatures')
  await expect(page.getByText(/^Uncommon · 1,000/)).toBeVisible()
  await expect(page.getByText(/^Rare · 5,000/)).toBeVisible()
  await expect(page.getByText(/^Epic · 10,000/)).toBeVisible()
  await expect(page.getByText(/900 steps left/)).toBeVisible()
})

test('with reduced motion the creature shows at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await seedProfile(page, { eggs: [readyEgg('epic')] })
  await hatch(page)
  await expect(page.getByTestId('hatch-screen')).toHaveAttribute('data-phase', 'reveal')
  await expect(page.getByText('Epic find!')).toBeVisible()
  await expect.poll(() => saved(page)).toEqual({ eggs: 0, creatures: 1 })
})
