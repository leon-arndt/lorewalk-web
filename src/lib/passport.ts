import type { EggTier, PlayerProfile, VisitRecord } from '@/types'
import { createEggFor } from '@/lib/profile'

// The passport: one page for each category. Each check-in stamps the page of
// its category, and a count of stamps pays out an egg of that type and coins.
// GameDesign.md "Passport" holds the rules.
export const PASSPORT_PAGES = ['heritage', 'landmark', 'arts', 'religious', 'nature', 'food'] as const

export const PASSPORT_GOALS = [3, 10, 25, 50, 100]
export const PASSPORT_COINS = [20, 40, 80, 150, 300]
// A goal further on gives a better egg.
export const PASSPORT_EGG_FLOOR: EggTier[] = ['common', 'common', 'rare', 'rare', 'epic']

export interface PassportPage {
  category: string
  stamps: VisitRecord[]   // oldest first, one for each place
  claimed: number         // how many goals paid out
  goal: number | null     // the stamps that the next goal needs, or null after the last goal
  ready: boolean          // the next goal is reached and waits for the claim
}

export function passportPage(profile: PlayerProfile, category: string): PassportPage {
  const seen = new Set<string>()
  const stamps: VisitRecord[] = []
  for (let i = profile.visitHistory.length - 1; i >= 0; i--) {
    const v = profile.visitHistory[i]
    if (v.poiCategory !== category || seen.has(v.poiId)) continue
    seen.add(v.poiId)
    stamps.push(v)
  }
  const claimed = profile.passportClaims[category] ?? 0
  const goal = PASSPORT_GOALS[claimed] ?? null
  return { category, stamps, claimed, goal, ready: goal !== null && stamps.length >= goal }
}

export function passportReadyCount(profile: PlayerProfile): number {
  return PASSPORT_PAGES.filter((c) => passportPage(profile, c).ready).length
}

// Pays out the next goal of a page. The egg comes from the place of the stamp
// that reached the goal. Returns null when the goal is not reached, or when no
// egg slot is free: the reward waits for a slot, so the player loses nothing.
export function claimPassportGoal(profile: PlayerProfile, category: string): { profile: PlayerProfile; coins: number } | null {
  const page = passportPage(profile, category)
  if (!page.ready || page.goal === null) return null
  if (profile.eggs.length >= profile.maxEggSlots) return null
  const stamp = page.stamps[page.goal - 1]
  const coins = PASSPORT_COINS[page.claimed]
  const egg = createEggFor(stamp.poiId, stamp.poiName, category, PASSPORT_EGG_FLOOR[page.claimed])
  return {
    coins,
    profile: {
      ...profile,
      coins: profile.coins + coins,
      eggs: [...profile.eggs, egg],
      passportClaims: { ...profile.passportClaims, [category]: page.claimed + 1 },
    },
  }
}
