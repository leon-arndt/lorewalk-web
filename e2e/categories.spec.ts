import { test, expect } from '@playwright/test'
import { makeProfile } from './profile-seed'

// Museum and Arts became one category, under the id 'arts'. A save from before
// the merge still holds 'museum'. normalizeProfile() moves it on load.
test('an older save moves its Museum eggs, creatures, and visits to Museums & Arts', async ({ page }) => {
  await page.goto('/')
  const old = makeProfile({
    eggs: [{ id: 'egg-1', poiId: 'sg-016', poiName: 'Asian Civilisations Museum', poiCategory: 'museum', tier: 'common', stepsRequired: 100, stepsProgress: 0, acquiredAt: '2026-11-01T00:00:00Z' }],
    hatchedCreatures: [{ id: 'c-1', species: 'Tuxedo Cat', emoji: '🐱', creatureType: 'stray', poiOriginId: 'sg-016', poiOriginName: 'Asian Civilisations Museum', poiCategory: 'museum', hatchedAt: '2026-11-01T00:00:00Z', level: 2, xp: 0 }],
    visitHistory: [{ poiId: 'sg-016', poiName: 'Asian Civilisations Museum', poiCategory: 'museum', visitedAt: '2026-11-01T00:00:00Z', xpEarned: 9 }],
  })
  const now = await page.evaluate(async (p) => {
    const { normalizeProfile } = await import('/src/lib/profile.ts')
    return normalizeProfile(p)
  }, old)
  expect(now.eggs[0].poiCategory).toBe('arts')
  expect(now.hatchedCreatures[0].poiCategory).toBe('arts')
  expect(now.hatchedCreatures[0].species).toBe('Tuxedo Cat')
  expect(now.visitHistory[0].poiCategory).toBe('arts')
})
