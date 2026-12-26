import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { makeProfile, seedProfile } from './profile-seed'

// The Weekly Walk: a solo walk earns the Lone badge of the month, and a party
// of friends walks 60,000 steps together. The party lives on the server, so
// these tests seed an anonymous session and answer every Supabase request
// themselves, as e2e/cloud-save.spec.ts does. No request reaches a project.
test.use({ timezoneId: 'Asia/Singapore' })

const ME = '11111111-2222-4333-8444-555555555555'
const ARIA = '22222222-3333-4444-8555-666666666666'
const BEN = '33333333-4444-4555-8666-777777777777'
const PARTY = '44444444-5555-4666-8777-888888888888'
const WEDNESDAY = new Date('2026-12-23T12:00:00+08:00')
const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }

function supabaseHost(): string {
  try {
    const url = readFileSync('.env.local', 'utf8').match(/^VITE_SUPABASE_URL=(.+)$/m)?.[1]?.trim()
    if (url) return new URL(url).hostname
  } catch {
    // no .env.local: the client falls back to its placeholder URL
  }
  return 'placeholder.supabase.co'
}
const HOST = supabaseHost()

const walk = (overrides: Record<string, unknown> = {}) => ({
  id: 'walk_test',
  weekStart: '2026-12-21T00:00:00.000Z',
  totalTargetSteps: 30000,
  joinedAt: '2026-12-21T08:00:00+08:00',
  startSteps: 0,
  partyId: null,
  completedAt: null,
  rewardClaimed: false,
  ...overrides,
})

interface MemberRow { party_id: string; player_id: string; name: string; invited_by_name: string | null; joined_at: string | null; steps: number }

interface Server {
  members: MemberRow[]
  invites: MemberRow[]
  calls: { fn: string; body: Record<string, unknown> }[]
}

async function goOnline(page: Page, local: Record<string, unknown>, server: Omit<Server, 'calls'>): Promise<Server> {
  const state: Server = { ...server, calls: [] }
  const cors = { 'access-control-allow-origin': '*' }
  await page.route((url) => url.hostname === HOST, async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path.startsWith('/rest/v1/rpc/')) {
      const fn = path.slice('/rest/v1/rpc/'.length)
      state.calls.push({ fn, body: route.request().postDataJSON() ?? {} })
      if (fn === 'create_walk_party') return route.fulfill({ json: PARTY, headers: cors })
      if (fn === 'join_walk_party') return route.fulfill({ json: 'joined', headers: cors })
      if (fn === 'invite_to_walk_party') return route.fulfill({ json: 'sent', headers: cors })
      return route.fulfill({ status: 204, headers: cors })
    }
    if (path === '/rest/v1/walk_party_members') {
      const rows = url.searchParams.has('party_id') ? state.members : state.invites
      return route.fulfill({ json: rows, headers: cors })
    }
    if (path === '/rest/v1/friendships') {
      return route.fulfill({
        json: [
          { player_a: ME, player_b: ARIA, name_a: 'Me', name_b: 'Aria', created_at: '2026-12-01T00:00:00Z' },
          { player_a: ME, player_b: BEN, name_a: 'Me', name_b: 'Ben', created_at: '2026-12-01T00:00:00Z' },
        ],
        headers: cors,
      })
    }
    return route.fulfill({ json: path.startsWith('/auth/') ? {} : [], headers: cors })
  })

  const jwtPart = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const expiresAt = Math.floor(Date.now() / 1000) + 86_400 * 30
  const session = {
    access_token: `${jwtPart({ alg: 'HS256', typ: 'JWT' })}.${jwtPart({ sub: ME, exp: expiresAt, role: 'authenticated', is_anonymous: true })}.sig`,
    token_type: 'bearer',
    expires_in: 86_400,
    expires_at: expiresAt,
    refresh_token: 'test-refresh-token',
    user: {
      id: ME, aud: 'authenticated', role: 'authenticated', is_anonymous: true,
      app_metadata: { provider: 'anonymous' }, user_metadata: {}, created_at: '2026-12-01T00:00:00Z',
    },
  }
  await page.addInitScript(({ profile, sessionKey, sessionValue }) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('lorewalk_profile', JSON.stringify(profile))
    localStorage.setItem('lorewalk.connectionMode', 'online')
    localStorage.setItem(sessionKey, JSON.stringify(sessionValue))
  }, { profile: makeProfile({ id: ME, displayName: 'Me', level: 5, ...local }), sessionKey: `sb-${HOST.split('.')[0]}-auth-token`, sessionValue: session })
  return state
}

async function openWalk(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Weekly Walk' }).click()
}

test.beforeEach(async ({ page }) => {
  await page.clock.setSystemTime(WEDNESDAY)
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
})

test('a solo walk earns the Lone badge of the month, one time', async ({ page }) => {
  await seedProfile(page, {
    level: 5,
    dailySteps: { '2026-12-21': 12000, '2026-12-22': 11000, '2026-12-23': 8000 },
    weeklyWalk: walk(),
  })
  await openWalk(page)
  await expect(page.getByText('30,000 / 30,000 steps')).toBeVisible()
  await page.getByRole('button', { name: 'Claim reward' }).click()
  // December is the Lone Sea Turtle.
  await expect(page.getByText('Lone Sea Turtle')).toBeVisible()
  await expect(page.getByText('Rare egg')).toBeVisible()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile') ?? '{}'))
  expect(saved.eggs.at(-1)).toMatchObject({ poiId: 'weekly_walk', tier: 'rare', stepsRequired: 5000 })
  expect(saved.loneBadges).toEqual(['2026-12'])
  expect(saved.weeklyWalk.rewardClaimed).toBe(true)

  // A reload would seed the old profile again, so the test goes by the nav.
  // The first tap ends the reveal, the next one closes the reward screen. The
  // button pulses without end once the reveal ends, so the click does not wait
  // for it to stand still.
  const collect = page.getByRole('button', { name: 'Collect!' })
  await expect(async () => {
    if (await collect.isVisible()) await collect.click({ timeout: 1000, force: true })
    await expect(collect).toHaveCount(0, { timeout: 500 })
  }).toPass()
  await page.getByRole('link', { name: 'Profile' }).click()
  await expect(page.getByTestId('lone-badge-2026-12')).toHaveAttribute('data-earned', 'true')
  await expect(page.getByTestId('lone-badge-2026-11')).toHaveAttribute('data-earned', 'false')
})

test('a second solo walk in the month gives no second badge', async ({ page }) => {
  await seedProfile(page, {
    level: 5,
    loneBadges: ['2026-12'],
    dailySteps: { '2026-12-21': 31000 },
    weeklyWalk: walk(),
  })
  await openWalk(page)
  await page.getByRole('button', { name: 'Claim reward' }).click()
  await expect(page.getByText('Weekly Walk Complete!')).toBeVisible()
  await expect(page.getByText('Lone Sea Turtle')).toHaveCount(0)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile') ?? '{}'))
  expect(saved.loneBadges).toEqual(['2026-12'])
})

test('offline, the panel offers the solo walk and names the badge, but no party', async ({ page }) => {
  await seedProfile(page, { level: 5, tickets: 1 })
  await openWalk(page)
  await expect(page.getByText('Earn the Lone Sea Turtle badge of December')).toBeVisible()
  await expect(page.getByText('A party walk needs online mode.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Start a party/ })).toBeDisabled()
  await page.getByRole('button', { name: /Walk solo/ }).click()
  await expect(page.getByText('Goal: 30,000 steps this week')).toBeVisible()
})

test('a party starts on the server and walks 60,000 steps', async ({ page }) => {
  const server = await goOnline(page, { tickets: 1 }, { members: [], invites: [] })
  await openWalk(page)
  await page.getByRole('button', { name: /Start a party/ }).click()
  await expect(page.getByText('Goal: 60,000 steps together this week')).toBeVisible()
  expect(server.calls.some((c) => c.fn === 'create_walk_party')).toBe(true)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile') ?? '{}'))
  expect(saved.tickets).toBe(0)
  expect(saved.weeklyWalk).toMatchObject({ partyId: PARTY, totalTargetSteps: 60000 })
})

test('the party adds up the steps of its members, and an invite waits', async ({ page }) => {
  const server = await goOnline(page, {
    dailySteps: { '2026-12-22': 15000, '2026-12-23': 5000 },
    weeklyWalk: walk({ partyId: PARTY, totalTargetSteps: 60000 }),
  }, {
    invites: [],
    members: [
      { party_id: PARTY, player_id: ME, name: 'Me', invited_by_name: null, joined_at: '2026-12-21T00:00:00Z', steps: 9000 },
      { party_id: PARTY, player_id: ARIA, name: 'Aria', invited_by_name: 'Me', joined_at: '2026-12-21T02:00:00Z', steps: 25000 },
      { party_id: PARTY, player_id: BEN, name: 'Ben', invited_by_name: 'Me', joined_at: null, steps: 0 },
    ],
  })
  await openWalk(page)
  // The device holds 20,000 steps, more than the 9,000 on the server. Ben has not joined.
  await expect(page.getByText('45,000 / 60,000 steps')).toBeVisible()
  await expect(page.getByText('25,000 steps')).toBeVisible()
  await expect(page.getByText('Invited')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Claim reward' })).toHaveCount(0)
  await expect.poll(() => server.calls.find((c) => c.fn === 'report_walk_steps')?.body).toEqual({ p_party: PARTY, p_steps: 20000 })
})

test('a full party claims the reward without a Lone badge', async ({ page }) => {
  await goOnline(page, {
    dailySteps: { '2026-12-22': 30000, '2026-12-23': 5000 },
    weeklyWalk: walk({ partyId: PARTY, totalTargetSteps: 60000 }),
  }, {
    invites: [],
    members: [
      { party_id: PARTY, player_id: ME, name: 'Me', invited_by_name: null, joined_at: '2026-12-21T00:00:00Z', steps: 35000 },
      { party_id: PARTY, player_id: ARIA, name: 'Aria', invited_by_name: 'Me', joined_at: '2026-12-21T02:00:00Z', steps: 25000 },
    ],
  })
  await openWalk(page)
  await expect(page.getByText('60,000 / 60,000 steps')).toBeVisible()
  await page.getByRole('button', { name: 'Claim reward' }).click()
  await expect(page.getByText('Your party walked 60,000 steps this week.')).toBeVisible()
  await expect(page.getByText('Lone Sea Turtle')).toHaveCount(0)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile') ?? '{}'))
  expect(saved.loneBadges).toEqual([])
})

test('a friend\'s invite joins their party for one ticket', async ({ page }) => {
  const server = await goOnline(page, { tickets: 1 }, {
    members: [],
    invites: [{ party_id: PARTY, player_id: ME, name: 'Me', invited_by_name: 'Aria', joined_at: null, steps: 0 }],
  })
  await openWalk(page)
  await expect(page.getByText('Aria asked you to a party walk')).toBeVisible()
  await page.getByRole('button', { name: 'Join - 1 ticket' }).click()
  await expect(page.getByText('Goal: 60,000 steps together this week')).toBeVisible()
  expect(server.calls.find((c) => c.fn === 'join_walk_party')?.body).toEqual({ p_party: PARTY, p_name: 'Me' })
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lorewalk_profile') ?? '{}'))
  expect(saved.tickets).toBe(0)
  expect(saved.weeklyWalk.partyId).toBe(PARTY)
})

test('a member invites a friend from the friend list', async ({ page }) => {
  const server = await goOnline(page, {
    weeklyWalk: walk({ partyId: PARTY, totalTargetSteps: 60000 }),
  }, {
    invites: [],
    members: [
      { party_id: PARTY, player_id: ME, name: 'Me', invited_by_name: null, joined_at: '2026-12-21T00:00:00Z', steps: 0 },
      { party_id: PARTY, player_id: ARIA, name: 'Aria', invited_by_name: 'Me', joined_at: '2026-12-21T02:00:00Z', steps: 100 },
    ],
  })
  await openWalk(page)
  await page.getByRole('button', { name: 'Invite a friend' }).click()
  // Aria is in the party already, so only Ben can get an invite.
  await expect(page.getByRole('button', { name: 'Aria' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Ben' }).click()
  await expect(page.getByText('Invite sent to Ben')).toBeVisible()
  expect(server.calls.find((c) => c.fn === 'invite_to_walk_party')?.body).toEqual({ p_party: PARTY, p_friend: BEN })
})
