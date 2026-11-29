import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { seedProfile } from './profile-seed'

// A friend sees the avatar the player designed. The player publishes the look
// with their stats in player_public_stats. The test answers Supabase itself.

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
const USER_ID = 'bbbbbbbb-2222-4333-8444-555555555555'
const cors = { 'access-control-allow-origin': '*' }

function anonSession() {
  const now = Math.floor(Date.now() / 1000)
  const part = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url')
  return {
    access_token: `${part({ alg: 'HS256' })}.${part({ sub: USER_ID, exp: now + 3600, role: 'authenticated', is_anonymous: true })}.sig`,
    token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'r',
    user: { id: USER_ID, aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  }
}

test('the player publishes their avatar look with their stats', async ({ page }) => {
  const uploads: Record<string, unknown>[] = []
  await page.route((url) => url.hostname === HOST, async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/auth/v1/signup') return route.fulfill({ json: anonSession(), headers: cors })
    if (path === '/rest/v1/player_public_stats' && route.request().method() === 'POST') {
      uploads.push(route.request().postDataJSON())
      return route.fulfill({ status: 201, json: [], headers: cors })
    }
    return route.fulfill({ json: [], headers: cors })
  })
  await seedProfile(page, { appearance: { hairColorId: 'silver' } } as never)
  await page.addInitScript(() => localStorage.setItem('lorewalk.connectionMode', 'online'))
  await page.goto('/profile')
  await expect.poll(() => uploads.length, { timeout: 20_000 }).toBeGreaterThan(0)
  expect(uploads[0]).toMatchObject({ player_id: USER_ID, appearance: expect.objectContaining({ hairColorId: 'silver' }) })
})
