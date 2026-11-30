import { test, expect } from '@playwright/test'
import { makeProfile } from './profile-seed'

// A saved profile that lacks a field, or holds a broken one, must not leave a
// blank screen: the app fills in the missing lists, and a crash shows the
// error screen with the message and a Reload button.
test.use({ viewport: { width: 390, height: 760 } })
const style = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe7dc' } }] }

async function openWith(page: import('@playwright/test').Page, edit: (p: Record<string, unknown>) => void) {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: style }))
  const p = makeProfile({}) as Record<string, unknown>
  edit(p)
  await page.addInitScript((saved) => {
    localStorage.setItem('lorewalk_profile', JSON.stringify(saved))
    localStorage.setItem('lorewalk.connectionMode', 'offline')
  }, p)
  await page.goto('/')
}

test('a profile without its visit history and achievements still opens', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openWith(page, (p) => { delete p.visitHistory; delete p.achievements })
  await expect(page.getByRole('link', { name: /profile/i }).first()).toBeVisible()
  await page.goto('/profile')
  await expect(page.getByText(/Day streak/i)).toBeVisible()
  expect(errors).toEqual([])
  await expect(page.getByTestId('crash-error')).toHaveCount(0)
})

test('a crash shows the error screen, not a blank page', async ({ page }) => {
  await openWith(page, (p) => { p.squads = 5 })
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible()
  await expect(page.getByTestId('crash-error')).toContainText('TypeError')
  await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible()
})
