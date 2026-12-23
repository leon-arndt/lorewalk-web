import { test, expect, type Page } from '@playwright/test'
import { seedProfile } from './profile-seed'

// The back button of the phone closes the top layer, then goes to the parent
// page, then asks for a second press. The browser history stands in for the
// button. The Android plugin itself is not covered.
test.use({ viewport: { width: 390, height: 760 } })

const CREATURE = {
  id: 'creature-1', species: 'Kampung Chicken', emoji: '🐔', creatureType: 'heritage',
  poiOriginId: 'poi-test', poiOriginName: 'Test Shrine', poiCategory: 'heritage',
  tier: 'common', level: 1, xp: 0, hatchedAt: new Date().toISOString(),
}
const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }
const PROMPT = 'Press back again to exit'

async function open(page: Page, path: string) {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  await seedProfile(page, { hatchedCreatures: [CREATURE] })
  await page.goto('about:blank')
  await page.goto(path)
  await expect(page.getByRole('navigation')).toBeVisible()
}

const back = (page: Page) => page.evaluate(() => window.history.back())
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name })

test('back closes a dialog, then the creature card, then goes to the map', async ({ page }) => {
  await open(page, '/')
  await tab(page, 'Creatures').click()
  await page.getByText('Kampung Chicken').first().click()
  const release = page.getByRole('button', { name: /release/i }).first()
  await release.click()
  await expect(page.getByRole('alertdialog')).toBeVisible()

  await back(page)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(release).toBeVisible()

  await back(page)
  await expect(release).toHaveCount(0)
  await expect(page).toHaveURL(/\/creatures$/)

  await back(page)
  await expect(page).toHaveURL(/:8849\/$/)
  await expect(page.getByText(PROMPT)).toHaveCount(0)
})

test('back on a page goes to its parent page', async ({ page }) => {
  await open(page, '/settings')
  await back(page)
  await expect(page).toHaveURL(/\/profile$/)
  await back(page)
  await expect(page).toHaveURL(/:8849\/$/)
})

test('back on the map asks first, and a second press leaves', async ({ page }) => {
  await open(page, '/')
  await back(page)
  await expect(page.getByText(PROMPT)).toBeVisible()
  await expect(page).toHaveURL(/:8849\/$/)
  await back(page)
  await expect(page).toHaveURL('about:blank')
})

test('the prompt starts again after a tap and after a wait', async ({ page }) => {
  await open(page, '/')
  await back(page)
  await expect(page.getByText(PROMPT)).toBeVisible()
  await tab(page, 'Squads').click()
  await expect(page).toHaveURL(/\/squads$/)
  await back(page)
  await expect(page).toHaveURL(/:8849\/$/)

  await back(page)
  await expect(page.getByText(PROMPT)).toBeVisible()
  await expect(page.getByText(PROMPT)).toHaveCount(0, { timeout: 8000 })
  await page.waitForTimeout(500)
  await back(page)
  await expect(page.getByText(PROMPT)).toBeVisible()
  await expect(page).toHaveURL(/:8849\/$/)
})
