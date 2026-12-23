import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { makeProfile, seedProfile } from './profile-seed'

// Block, unblock, report, and remove a friend. The tests seed an anonymous
// session and answer every Supabase request themselves, as
// e2e/walk-party.spec.ts does. No request reaches a project.
const ME = '11111111-2222-4333-8444-555555555555'
const ARIA = '22222222-3333-4444-8555-666666666666'
const BEN = '33333333-4444-4555-8666-777777777777'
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

interface Server {
  friends: { id: string; name: string }[]
  blocked: { id: string; name: string }[]
  calls: { fn: string; body: Record<string, unknown> }[]
}

async function goOnline(page: Page): Promise<Server> {
  const state: Server = {
    friends: [{ id: ARIA, name: 'Aria' }, { id: BEN, name: 'Ben' }],
    blocked: [],
    calls: [],
  }
  const cors = { 'access-control-allow-origin': '*' }
  await page.route((url) => url.hostname === HOST, async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path.startsWith('/rest/v1/rpc/')) {
      const fn = path.slice('/rest/v1/rpc/'.length)
      const body = route.request().postDataJSON() ?? {}
      state.calls.push({ fn, body })
      const other = state.friends.find((f) => f.id === body.p_player)
      if (fn === 'block_player' && other) {
        state.friends = state.friends.filter((f) => f !== other)
        state.blocked.push(other)
      }
      if (fn === 'remove_friend') state.friends = state.friends.filter((f) => f.id !== body.p_player)
      if (fn === 'unblock_player') state.blocked = state.blocked.filter((f) => f.id !== body.p_player)
      if (fn === 'report_player') return route.fulfill({ json: 'sent', headers: cors })
      if (fn === 'get_active_friend_code') {
        return route.fulfill({ json: [{ code: 'MEME-2345', expires_at: '2030-01-01T00:00:00Z' }], headers: cors })
      }
      return route.fulfill({ status: 204, headers: cors })
    }
    if (path === '/rest/v1/friendships') {
      return route.fulfill({
        json: state.friends.map((f) => ({ player_a: ME, player_b: f.id, name_a: 'Me', name_b: f.name, created_at: '2026-12-01T00:00:00Z' })),
        headers: cors,
      })
    }
    if (path === '/rest/v1/player_blocks') {
      return route.fulfill({ json: state.blocked.map((b) => ({ blocked: b.id, blocked_name: b.name })), headers: cors })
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
  }, { profile: makeProfile({ id: ME, displayName: 'Me', level: 5 }), sessionKey: `sb-${HOST.split('.')[0]}-auth-token`, sessionValue: session })
  return state
}

async function openFriend(page: Page, name: string) {
  await page.goto('/profile')
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
}

test.beforeEach(async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
})

test('blocking a friend removes them and lists them as blocked, and unblock undoes it', async ({ page }) => {
  const server = await goOnline(page)
  await openFriend(page, 'Aria')
  await page.getByRole('button', { name: 'Block', exact: true }).click()
  await expect(page.getByRole('alertdialog', { name: 'Block Aria?' })).toBeVisible()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Block', exact: true }).click()

  await expect(page.getByText('You blocked Aria')).toBeVisible()
  expect(server.calls.find((c) => c.fn === 'block_player')?.body).toEqual({ p_player: ARIA })
  await expect(page.getByRole('button', { name: /^Aria/ })).toHaveCount(0)
  const blocked = page.getByTestId('blocked-list')
  await expect(blocked.getByText('Aria')).toBeVisible()

  await blocked.getByRole('button', { name: 'Unblock' }).click()
  await expect(page.getByText('You unblocked Aria')).toBeVisible()
  expect(server.calls.find((c) => c.fn === 'unblock_player')?.body).toEqual({ p_player: ARIA })
  await expect(blocked).toHaveCount(0)
})

test('a report sends the reason and the note, and blocks only when asked', async ({ page }) => {
  const server = await goOnline(page)
  await openFriend(page, 'Ben')
  await page.getByRole('button', { name: 'Report', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Report Ben' })
  await expect(dialog.getByRole('button', { name: 'Send report' })).toBeDisabled()
  await dialog.getByRole('radio', { name: 'Cheating' }).click()
  await dialog.getByLabel('What happened? (optional)').fill('  500k steps in an hour  ')
  await dialog.getByLabel('Also block Ben').uncheck()
  await dialog.getByRole('button', { name: 'Send report' }).click()

  await expect(page.getByText('Thanks. The team will look at your report.')).toBeVisible()
  expect(server.calls.find((c) => c.fn === 'report_player')?.body).toEqual({
    p_player: BEN, p_reason: 'cheating', p_note: '500k steps in an hour',
  })
  expect(server.calls.some((c) => c.fn === 'block_player')).toBe(false)
  // The friend sheet stays open, because Ben is still a friend.
  await expect(page.getByRole('button', { name: 'Remove friend' })).toBeVisible()
})

test('a report with "Also block" blocks the player too', async ({ page }) => {
  const server = await goOnline(page)
  await openFriend(page, 'Ben')
  await page.getByRole('button', { name: 'Report', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Report Ben' })
  await dialog.getByRole('radio', { name: 'Offensive name' }).click()
  await dialog.getByRole('button', { name: 'Send report' }).click()

  await expect(page.getByTestId('blocked-list').getByText('Ben')).toBeVisible()
  expect(server.calls.map((c) => c.fn).filter((f) => f === 'report_player' || f === 'block_player'))
    .toEqual(['report_player', 'block_player'])
})

test('remove friend asks first, then removes without a block', async ({ page }) => {
  const server = await goOnline(page)
  await openFriend(page, 'Aria')
  await page.getByRole('button', { name: 'Remove friend' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click()
  expect(server.calls.some((c) => c.fn === 'remove_friend')).toBe(false)
  // A tap in the dialog must not close the friend sheet behind it.
  await expect(page.getByRole('button', { name: 'Remove friend' })).toBeVisible()

  await page.getByRole('button', { name: 'Remove friend' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByText('Aria is no longer your friend')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Aria/ })).toHaveCount(0)
  await expect(page.getByTestId('blocked-list')).toHaveCount(0)
})

test('offline, the test friends show no safety actions', async ({ page }) => {
  await seedProfile(page, {})
  await page.addInitScript(() => localStorage.setItem('lorewalk.connectionMode', 'offline'))
  await page.goto('/profile')
  await page.getByRole('button', { name: /^Aria Tanaka/ }).click()
  await expect(page.getByText('Friend since', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Block', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Report', exact: true })).toHaveCount(0)
})
