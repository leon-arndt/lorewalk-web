import { test, expect } from '@playwright/test'

// Otters: the Small-clawed Otter hatches from rare nature eggs, and the
// Smooth-coated Otter from epic landmark eggs and, through alsoIn, from epic
// nature eggs. drawCreature() picks at random, so the test draws many times.
test('otters hatch from nature and landmark eggs', async ({ page }) => {
  await page.goto('/')
  const seen = await page.evaluate(async () => {
    const { drawCreature } = await import('/src/data/creatures.ts')
    const draw = (category: string, tier: string) => {
      const species = new Set<string>()
      for (let i = 0; i < 400; i++) species.add(drawCreature(category, tier).species)
      return [...species]
    }
    return { natureRare: draw('nature', 'rare'), natureEpic: draw('nature', 'epic'), landmarkEpic: draw('landmark', 'epic') }
  })
  expect(seen.natureRare).toContain('Small-clawed Otter')
  expect(seen.natureEpic).toContain('Smooth-coated Otter')
  expect(seen.landmarkEpic).toContain('Smooth-coated Otter')
})
