import type { GuideState, GuideStep, PlayerProfile } from '@/types'
import { creaturePower } from '@/lib/profile'

// The first steps guide. A new player meets one part of the game at a time:
//   egg     the starter egg. Only the landmarks near the player show.
//   food    the first creature hatched: food shows at the hawker centres.
//   places  the first food trip went out: every place, find, and trail shows.
//   lore    a creature has the power for a search: the lore scrolls show.
//   shop    the first lore card came home: the coins have a use.
//   done    the guide is over.
// Check-in works at every step. Each step shows a short card one time, and the
// guide moves on only after the player closed the card of the step.
export const GUIDE_STEPS: GuideStep[] = ['egg', 'food', 'places', 'lore', 'shop', 'done']

export const GUIDE_DONE: GuideState = { step: 'done', seen: 'done', at: new Date(0).toISOString(), fed: true }

// Before the places open, a landmark shows on the map only this near the player.
export const GUIDE_LANDMARK_RADIUS_M = 1000

// The power of one creature that opens Lost Lore: a creature at level 5.
export const LORE_UNLOCK_POWER = 25

// A player with no food near them still gets the places after a day.
const FOOD_STEP_MAX_MS = 24 * 3_600_000

// True when the guide reached `step`, so that part of the game is open.
export function guideReached(profile: PlayerProfile, step: GuideStep): boolean {
  return GUIDE_STEPS.indexOf(profile.guide.step) >= GUIDE_STEPS.indexOf(step)
}

// The card of the current step waits for the player.
export function guideCardOpen(profile: PlayerProfile): boolean {
  return profile.guide.step !== 'done' && profile.guide.seen !== profile.guide.step
}

// The feed tip: the first food is in the pantry, and the player has not fed a
// creature yet. It waits for the card of a step.
export function feedTipOpen(profile: PlayerProfile): boolean {
  return !profile.guide.fed && profile.hatchedCreatures.length > 0
    && profile.foodInventory.length > 0 && !guideCardOpen(profile)
}

function isStepDone(profile: PlayerProfile, now: number): boolean {
  switch (profile.guide.step) {
    case 'egg': return profile.hatchedCreatures.length > 0
    case 'food': return profile.foodNodes.some((n) => n.expedition)
      || now - new Date(profile.guide.at).getTime() > FOOD_STEP_MAX_MS
    case 'places': return profile.hatchedCreatures.some((c) => creaturePower(c) >= LORE_UNLOCK_POWER)
    case 'lore': return profile.loreCards.length > 0
    case 'shop': return true
    case 'done': return false
  }
}

// The step that the guide should be at now. It moves one step at a time, and
// only after the player saw the card of the step, so no card is skipped.
export function nextGuideStep(profile: PlayerProfile, now = Date.now()): GuideStep {
  const { step, seen } = profile.guide
  if (step === 'done' || seen !== step || !isStepDone(profile, now)) return step
  return GUIDE_STEPS[GUIDE_STEPS.indexOf(step) + 1]
}
