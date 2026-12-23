import { test, expect } from '@playwright/test'
import { seedProfile } from './profile-seed'

// The party walk lasts a week. The count of one day starts at 0 at midnight,
// so the walk adds up each day since the join, less the steps of the join day
// before the join.
test.use({ timezoneId: 'Asia/Singapore' })

const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }

test('the party walk keeps the steps of the days before today', async ({ page }) => {
  // Wednesday noon in Singapore. The walk started on Monday afternoon.
  await page.clock.setSystemTime(new Date('2026-12-23T12:00:00+08:00'))
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  await seedProfile(page, {
    level: 5,
    dailySteps: { '2026-12-20': 9000, '2026-12-21': 4000, '2026-12-22': 6000, '2026-12-23': 2000 },
    weeklyWalk: {
      id: 'walk_test',
      weekStart: '2026-12-21T00:00:00.000Z',
      totalTargetSteps: 30000,
      partyMembers: [{ id: 'player', name: 'You', emoji: '🧭', targetSteps: 30000, isPlayer: true }],
      joinedAt: '2026-12-21T15:00:00+08:00',
      startSteps: 1000,
      completedAt: null,
      rewardClaimed: false,
    },
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Weekly Walk' }).click()
  // 4,000 + 6,000 + 2,000, less the 1,000 of Monday before the join. Sunday is before the walk.
  await expect(page.getByText('11,000 steps / 30,000 steps').first()).toBeVisible()
})
