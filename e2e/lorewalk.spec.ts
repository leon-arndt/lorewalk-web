import { test, expect } from '@playwright/test'
import { seedProfile } from './profile-seed'

// ── Fixtures ─────────────────────────────────────────────────────────────────

const READY_EGG = {
  id: 'egg-ready',
  poiId: 'poi-test',
  poiName: 'Test Shrine',
  poiCategory: 'heritage',
  tier: 'common',
  stepsRequired: 100,
  stepsProgress: 100,
  acquiredAt: new Date().toISOString(),
}

const TEST_CREATURE = {
  id: 'creature-1',
  species: 'Kampung Chicken',
  emoji: '🐔',
  creatureType: 'heritage',
  poiOriginId: 'poi-test',
  poiOriginName: 'Test Shrine',
  poiCategory: 'heritage',
  hatchedAt: new Date().toISOString(),
  level: 1,
  xp: 0,
}

const TEST_FOOD = {
  id: 'food-inv-1',
  foodId: 'kaya_toast',
  acquiredAt: new Date().toISOString(),
}

const VISIT_RECORD = {
  poiId: 'poi-visited',
  poiName: 'Fort Canning',
  poiCategory: 'heritage',
  visitedAt: new Date().toISOString(),
  xpEarned: 50,
  lat: 1.2932,
  lon: 103.8461,
}

const SQUAD_WITH_CREATURE = [
  { id: 'squad-1', name: 'Squad Alpha', slots: ['creature-1', null, null, null], expedition: null },
  { id: 'squad-2', name: 'Squad Beta',  slots: [null, null, null, null], expedition: null },
  { id: 'squad-3', name: 'Squad Gamma', slots: [null, null, null, null], expedition: null },
]

// ── Map and navigation ────────────────────────────────────────────────────────

test.describe('Map and navigation', () => {
  test('app loads and bottom nav is visible', async ({ page }) => {
    await seedProfile(page)
    await page.goto('/')
    await expect(page.locator('nav')).toBeVisible()
  })

  test('map canvas renders within 10 seconds', async ({ page }) => {
    test.skip(true, 'requires hardware WebGL — run manually on a GPU-enabled machine')
    await seedProfile(page)
    await page.goto('/')
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 10_000 })
  })

  test('bottom nav links route to correct pages', async ({ page }) => {
    await seedProfile(page)
    await page.goto('/')
    await page.getByRole('link', { name: 'Creatures' }).click()
    await expect(page).toHaveURL('/creatures')
    await page.getByRole('link', { name: 'Squads' }).click()
    await expect(page).toHaveURL('/squads')
    await page.getByRole('link', { name: 'Profile' }).click()
    await expect(page).toHaveURL('/profile')
    // Exact: the map stays mounted under every tab, so its attribution links
    // (MapLibre, OpenStreetMap) also match a substring search for "Map".
    await page.getByRole('link', { name: 'Map', exact: true }).click()
    await expect(page).toHaveURL('/')
  })
})

// ── Creatures page ────────────────────────────────────────────────────────────

test.describe('Creatures page', () => {
  test('a brand-new profile starts with a common egg that hatches after 100 steps', async ({ page }) => {
    // No seed: the app makes its own new profile.
    await page.goto('/creatures')
    await expect(page.getByText('Starter egg')).toBeVisible()
    // A common egg needs 100 steps.
    await expect(page.getByText('100 steps left')).toBeVisible()

    await page.getByRole('link', { name: 'Profile' }).click()
    await page.getByRole('button', { name: /\+100.*steps/i }).first().click()
    await page.waitForFunction(() => {
      const saved = JSON.parse(localStorage.getItem('lorewalk_profile') ?? 'null')
      return saved?.eggs?.[0]?.poiId === 'starter' && saved.eggs[0].stepsProgress >= 100
    })
    await page.getByRole('link', { name: 'Creatures' }).click()
    await page.getByText('Tap to hatch!').click()
    await expect(page.getByText('Hatched!')).toBeVisible()
    await expect(page.getByText('From your starter egg')).toBeVisible()
  })

  test('shows egg slots and creature collection sections', async ({ page }) => {
    await seedProfile(page)
    await page.goto('/creatures')
    await expect(page.getByText(/hatching/i)).toBeVisible()
    await expect(page.getByText(/collection/i)).toBeVisible()
  })

  test('ready egg shows Tap to hatch label', async ({ page }) => {
    await seedProfile(page, { eggs: [READY_EGG] })
    await page.goto('/creatures')
    await expect(page.getByText('Tap to hatch!')).toBeVisible()
  })

  test('tapping a ready egg opens the hatch reward screen', async ({ page }) => {
    await seedProfile(page, { eggs: [READY_EGG] })
    await page.goto('/creatures')
    await page.getByText('Tap to hatch!').click()
    await expect(page.getByText('Hatched!')).toBeVisible({ timeout: 5_000 })
  })

  test('a ready egg in a full collection says why it does not hatch', async ({ page }) => {
    // Level 1 holds 20 creatures.
    const full = Array.from({ length: 20 }, (_, i) => ({ ...TEST_CREATURE, id: `full-${i}` }))
    await seedProfile(page, { level: 1, eggs: [READY_EGG], hatchedCreatures: full })
    await page.goto('/creatures')
    await page.getByRole('button', { name: /tap to hatch/i }).click()
    await expect(page.getByText(/Storage full/).first()).toBeVisible()
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!))
    expect(saved.eggs).toHaveLength(1)
    expect(saved.hatchedCreatures).toHaveLength(20)
  })

  test('a level 1 player with 6 creatures still hatches an egg', async ({ page }) => {
    const six = Array.from({ length: 6 }, (_, i) => ({ ...TEST_CREATURE, id: `six-${i}` }))
    await seedProfile(page, { level: 1, eggs: [READY_EGG], hatchedCreatures: six })
    await page.goto('/creatures')
    await expect(page.getByText('6 / 20')).toBeVisible()
    await page.getByRole('button', { name: /tap to hatch/i }).click()
    await expect(page.getByText('Hatched!')).toBeVisible({ timeout: 5_000 })
  })

  test('a rare egg from an older save needs the lower step count of today', async ({ page }) => {
    const oldRare = { ...READY_EGG, id: 'egg-old-rare', tier: 'rare', stepsRequired: 1000, stepsProgress: 100 }
    await seedProfile(page, { eggs: [oldRare] })
    await page.goto('/creatures')
    await expect(page.getByText('400 steps left')).toBeVisible()
  })

  test('partial egg shows steps remaining', async ({ page }) => {
    const partialEgg = { ...READY_EGG, id: 'egg-partial', stepsProgress: 50 }
    await seedProfile(page, { eggs: [partialEgg] })
    await page.goto('/creatures')
    await expect(page.getByText('50 steps left')).toBeVisible()
  })

  test('pantry shows food name and tap-to-feed hint when food exists', async ({ page }) => {
    await seedProfile(page, { foodInventory: [TEST_FOOD], hatchedCreatures: [TEST_CREATURE] })
    await page.goto('/creatures')
    await expect(page.getByText('Kaya Toast')).toBeVisible()
    await expect(page.getByText('Tap a creature to feed it.')).toBeVisible()
  })

  test('tapping a creature opens the detail view with food section', async ({ page }) => {
    await seedProfile(page, { foodInventory: [TEST_FOOD], hatchedCreatures: [TEST_CREATURE] })
    await page.goto('/creatures')
    await page.getByText('Kampung Chicken').click()
    await expect(page.getByText('Drag a food onto the creature')).toBeVisible()
    await expect(page.getByText('Kaya Toast').last()).toBeVisible()
  })

  test('the detail view of the Hornbill names its real species', async ({ page }) => {
    await seedProfile(page, { hatchedCreatures: [{ ...TEST_CREATURE, species: 'Hornbill', emoji: '🐦', poiCategory: 'nature' }] })
    await page.goto('/creatures')
    await page.getByText('Hornbill').click()
    await expect(page.getByText(/The Oriental Pied Hornbill \(Anthracoceros albirostris\)/)).toBeVisible()
  })

  test('a creature of a retired species becomes a Singapore critter and keeps its level', async ({ page }) => {
    const statue = { ...TEST_CREATURE, id: 'old-1', species: 'Stonewarden', emoji: '🗿', poiCategory: 'religious', level: 4 }
    await seedProfile(page, { hatchedCreatures: [statue] })
    await page.goto('/creatures')
    await expect(page.getByText('Uwu-bird ♀')).toBeVisible()
    await expect(page.getByText('Stonewarden')).toHaveCount(0)
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!).hatchedCreatures[0])
    expect(saved).toMatchObject({ id: 'old-1', species: 'Uwu-bird ♀', level: 4 })
  })

  test('a cut common cat becomes the nearest kept cat and keeps its level', async ({ page }) => {
    const cat = (id: string, species: string, level: number) => ({ ...TEST_CREATURE, id, species, emoji: '🐈', creatureType: 'stray', poiCategory: 'religious', level })
    await seedProfile(page, { hatchedCreatures: [cat('c-1', 'Tuxedo Cat', 3), cat('c-2', 'Calico Cat', 4), cat('c-3', 'Siamese Cat', 2)] })
    await page.goto('/creatures')
    await expect(page.getByText('Black Cat')).toBeVisible()
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!).hatchedCreatures)
    expect(saved).toMatchObject([
      { id: 'c-1', species: 'Black Cat', level: 3 },
      { id: 'c-2', species: 'Orange Cat', level: 4 },
      { id: 'c-3', species: 'White Cat', level: 2 },
    ])
  })

  test('every older koel name becomes the uwu bird and keeps its level', async ({ page }) => {
    const koel = (id: string, species: string, level: number) => ({ ...TEST_CREATURE, id, species, emoji: '🐦', poiCategory: 'landmark', level })
    await seedProfile(page, {
      hatchedCreatures: [koel('k-1', 'Asian Koel', 2), koel('k-2', 'Speckled Koel', 3), koel('k-3', 'Asian Koel ♂', 4), koel('k-4', 'Asian Koel ♀', 5)],
    })
    await page.goto('/creatures')
    await expect(page.getByText('Uwu-bird ♂')).toHaveCount(2)
    await expect(page.getByText(/Koel/)).toHaveCount(0)
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile')!).hatchedCreatures)
    expect(saved).toMatchObject([
      { id: 'k-1', species: 'Uwu-bird ♂', level: 2 },
      { id: 'k-2', species: 'Uwu-bird ♀', level: 3 },
      { id: 'k-3', species: 'Uwu-bird ♂', level: 4 },
      { id: 'k-4', species: 'Uwu-bird ♀', level: 5 },
    ])
  })

  test('a feed that levels the creature up shows it in the open detail view', async ({ page }) => {
    // Level 1 needs 20 XP. Kaya Toast gives 20, so 15 + 20 is level 2 with 15 XP.
    await seedProfile(page, { foodInventory: [TEST_FOOD], hatchedCreatures: [{ ...TEST_CREATURE, xp: 15 }] })
    await page.goto('/creatures')
    await page.getByText('Kampung Chicken').click()
    await expect(page.getByText('15 / 20 XP')).toBeVisible()

    const chip = page.getByText('+20 XP').last()
    const zone = page.locator('[data-dropzone="creature"]')
    const from = (await chip.boundingBox())!
    const to = (await zone.boundingBox())!
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
    await page.mouse.up()

    await expect(page.getByTestId('creature-level-up')).toBeVisible()
    await expect(page.getByText('15 / 40 XP')).toBeVisible()
    await expect(page.getByText(/Lvl 2/)).toBeVisible()
    await expect(page.getByTestId('creature-level-up')).toBeHidden({ timeout: 5_000 })
  })

  test('creature detail view shows release button', async ({ page }) => {
    await seedProfile(page, { foodInventory: [TEST_FOOD], hatchedCreatures: [TEST_CREATURE] })
    await page.goto('/creatures')
    await page.getByText('Kampung Chicken').click()
    await expect(page.getByRole('button', { name: /release/i })).toBeVisible()
  })

  test('release asks in a game dialog, and only the red button releases', async ({ page }) => {
    page.on('dialog', () => { throw new Error('native dialog opened') })
    await seedProfile(page, { foodInventory: [TEST_FOOD], hatchedCreatures: [TEST_CREATURE] })
    await page.goto('/creatures')
    await page.getByText('Kampung Chicken').click()
    await page.getByRole('button', { name: /release/i }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog.getByText('Release Kampung Chicken?')).toBeVisible()
    await dialog.getByRole('button', { name: 'Keep Kampung Chicken' }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: /release/i }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Release', exact: true }).click()
    await expect(page.getByText('Kampung Chicken')).toHaveCount(0)
  })
})

// ── Profile dev cheats ────────────────────────────────────────────────────────

test.describe('Profile dev cheats', () => {
  test('dev cheats panel is visible in dev mode', async ({ page }) => {
    await seedProfile(page)
    await page.goto('/profile')
    await expect(page.getByText(/dev cheats/i)).toBeVisible()
  })

  test('+100 coins cheat updates coin display', async ({ page }) => {
    await seedProfile(page, { coins: 0 })
    await page.goto('/profile')
    await page.getByRole('button', { name: /\+100.*🪙/i }).click()
    // Wait for saveProfile to write the new balance before navigating
    await page.waitForFunction(() => {
      const raw = localStorage.getItem('lorewalk_profile')
      if (!raw) return false
      return JSON.parse(raw).coins >= 100
    })
    // Coins left the profile page, and the map HUD's CoinCapsule needs hardware
    // WebGL, so check the Squads coin chip. Navigate by link, not goto: a reload
    // would re-run seedProfile's init script and wipe the cheat.
    await page.getByRole('link', { name: 'Squads' }).click()
    await expect(page.getByRole('button', { name: /🪙.*100/i })).toBeVisible()
  })

  test('+100 steps cheat hatches a 100-step egg', async ({ page }) => {
    const unreadyEgg = { ...READY_EGG, id: 'egg-unready', stepsProgress: 0 }
    await seedProfile(page, { eggs: [unreadyEgg] })
    await page.goto('/profile')
    await page.getByRole('button', { name: /\+100.*steps/i }).first().click()
    // Wait for saveProfile to write the egg progress before navigating
    await page.waitForFunction(() => {
      const raw = localStorage.getItem('lorewalk_profile')
      if (!raw) return false
      return JSON.parse(raw).eggs[0]?.stepsProgress >= 100
    })
    await page.getByRole('link', { name: 'Creatures' }).click()
    await expect(page.getByText('Tap to hatch!')).toBeVisible()
  })
})

// ── Squads page ───────────────────────────────────────────────────────────────

test.describe('Squads page', () => {
  test('renders squad names', async ({ page }) => {
    await seedProfile(page)
    await page.goto('/squads')
    await expect(page.getByRole('textbox').first()).toHaveValue('Squad Alpha')
  })

  test('creature assigned to a squad slot appears in the grid', async ({ page }) => {
    await seedProfile(page, {
      hatchedCreatures: [TEST_CREATURE],
      squads: SQUAD_WITH_CREATURE,
    })
    await page.goto('/squads')
    // CreaturePreview shows the emoji, then swaps in the 3D render (alt = species)
    const slot = page.locator('button').filter({ has: page.getByRole('img', { name: 'Kampung Chicken' }) }).first()
    await expect(slot).toBeVisible()
  })

  test('a squad names the bonus that its creatures give', async ({ page }) => {
    await seedProfile(page, {
      hatchedCreatures: [TEST_CREATURE],
      squads: SQUAD_WITH_CREATURE,
    })
    await page.goto('/squads')
    await expect(page.getByText(/walks with you on the map/i)).toBeVisible()
    await expect(page.getByText('Heritage +25%')).toBeVisible()
  })

  test('a tap on a squad member asks first, and Remove takes it out', async ({ page }) => {
    await seedProfile(page, {
      hatchedCreatures: [TEST_CREATURE],
      squads: SQUAD_WITH_CREATURE,
    })
    await page.goto('/squads')
    await page.locator('button').filter({ has: page.getByRole('img', { name: 'Kampung Chicken' }) }).first().click()
    // The tap alone changes nothing.
    await expect(page.getByText('Change creature')).toBeVisible()
    await expect(page.getByText('Heritage +25%')).toBeVisible()
    await page.getByRole('button', { name: 'Remove from squad' }).click()
    await expect(page.getByText('Heritage +25%')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /send on expedition/i })).toHaveCount(0)
  })

  test('squad with creature shows Send on expedition button', async ({ page }) => {
    await seedProfile(page, {
      hatchedCreatures: [TEST_CREATURE],
      squads: SQUAD_WITH_CREATURE,
    })
    await page.goto('/squads')
    await expect(page.getByRole('button', { name: /send on expedition/i })).toBeVisible()
  })

  test('Send on expedition opens destination picker with visited POIs', async ({ page }) => {
    await seedProfile(page, {
      hatchedCreatures: [TEST_CREATURE],
      squads: SQUAD_WITH_CREATURE,
      visitHistory: [VISIT_RECORD],
    })
    await page.goto('/squads')
    await page.getByRole('button', { name: /send on expedition/i }).click()
    await expect(page.getByText('Fort Canning')).toBeVisible()
  })

  test('dispatching expedition to a POI starts it and shows countdown', async ({ page }) => {
    await seedProfile(page, {
      hatchedCreatures: [TEST_CREATURE],
      squads: SQUAD_WITH_CREATURE,
      visitHistory: [VISIT_RECORD],
    })
    await page.goto('/squads')
    await page.getByRole('button', { name: /send on expedition/i }).click()
    await page.getByText('Fort Canning').click()
    // After dispatch, the expedition countdown should appear
    await expect(page.getByText(/\d:\d\d/)).toBeVisible({ timeout: 5_000 })
  })
})

// ── Lost Lore (map page) ──────────────────────────────────────────────────────

test.describe('Lost Lore', () => {
  test('map page renders without error when lore nodes exist in profile', async ({ page }) => {
    const shrineNode = {
      id: 'shrine-1',
      poiId: 'poi-shrine',
      poiName: 'Old Fort Gate',
      poiCategory: 'heritage',
      lat: 1.2935,
      lon: 103.8445,
      difficulty: 15,
      spawnedAt: new Date().toISOString(),
      expedition: null,
      clearedUntil: null,
    }
    await seedProfile(page, { hatchedCreatures: [TEST_CREATURE], shrineNodes: [shrineNode] })
    await page.goto('/')
    // Nav still functional - no crash (map canvas requires hardware WebGL, checked separately)
    await expect(page.locator('nav')).toBeVisible()
  })
})
