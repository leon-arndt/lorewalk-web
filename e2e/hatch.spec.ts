import { test, expect } from '@playwright/test'
import { seedProfile } from './profile-seed'

function readyEgg(tier: 'common' | 'rare' | 'epic', isShiny = false) {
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

test('with reduced motion the creature shows at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await seedProfile(page, { eggs: [readyEgg('epic')] })
  await hatch(page)
  await expect(page.getByTestId('hatch-screen')).toHaveAttribute('data-phase', 'reveal')
  await expect(page.getByText('Epic find!')).toBeVisible()
  await expect.poll(() => saved(page)).toEqual({ eggs: 0, creatures: 1 })
})
