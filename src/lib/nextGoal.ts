import { haversineDistance } from '@/lib/mapUtils'
import { bestFoodTeamPower, isEggReady, isPoiLocked } from '@/lib/profile'
import { foodPowerRequirement, getFoodDef } from '@/data/foods'
import { isInviteOpen } from '@/lib/invites'
import type { PlayerPosition, PlayerProfile, Poi } from '@/types'

// The one most useful thing for the player to do next. The map shows it as a slim bar.
export type NextGoal =
  | { kind: 'egg'; poiName: string }
  | { kind: 'squad'; name: string }
  | { kind: 'chest' }
  | { kind: 'poi'; poi: Poi; distanceM: number | null }
  | { kind: 'hatch'; steps: number }
  | { kind: 'food'; id: string; foodId: string; name: string; distanceM: number | null }
  | { kind: 'lore'; id: string; name: string; distanceM: number | null }
  | { kind: 'invite'; poi: Poi; fromName: string; distanceM: number | null }

// Something to collect comes first: it is a reward the player already earned.
// During the first steps guide, the thing that the guide teaches comes next:
// the nearest dish to fetch, or the nearest lore to search. Then comes the
// nearest place that a friend asked the player to meet at. After that comes
// the nearest place that the player can still check in at. With no GPS fix the
// first such place shows without a distance. A player with no place near them
// during the egg step sees the steps that the egg still needs. Returns null
// when nothing is ready and every nearby place is visited.
export function pickNextGoal(input: {
  profile: PlayerProfile
  readySquadName: string | null
  pois: Poi[]
  visitedPois: Set<string>
  position: PlayerPosition | null
}): NextGoal | null {
  const { profile, readySquadName, pois, visitedPois, position } = input

  const egg = profile.eggs.find(isEggReady)
  if (egg) return { kind: 'egg', poiName: egg.poiName }
  if (readySquadName) return { kind: 'squad', name: readySquadName }
  if (profile.pendingStreakChest) return { kind: 'chest' }

  const step = profile.guide.step
  if (step === 'food') {
    // Only a dish that the player's creatures can fetch, such as a snack for the starter creature.
    const power = bestFoodTeamPower(profile.hatchedCreatures)
    const food = nearest(profile.foodNodes.filter((n) => !n.expedition && foodPowerRequirement(n.foodId) <= power), position)
    if (food) {
      const name = getFoodDef(food.item.foodId)?.name ?? food.item.foodId
      return { kind: 'food', id: food.item.id, foodId: food.item.foodId, name, distanceM: food.distanceM }
    }
  }
  if (step === 'lore') {
    const lore = nearest(profile.shrineNodes.filter((n) => !n.expedition && !n.clearedUntil), position)
    if (lore) return { kind: 'lore', id: lore.item.id, name: lore.item.poiName, distanceM: lore.distanceM }
  }

  const now = Date.now()
  const invite = nearest(profile.invitesIn.filter((i) => isInviteOpen(i, now)), position)
  if (invite) {
    const inv = invite.item
    // The place can be outside the loaded list, such as a marker before the places open.
    const poi = pois.find((p) => p.id === inv.poiId) ?? {
      id: inv.poiId, name: inv.poiName, description: '', lat: inv.lat, lon: inv.lon, kind: 'permanent', category: inv.poiCategory,
    }
    return { kind: 'invite', poi, fromName: inv.fromName, distanceM: invite.distanceM }
  }

  const open = nearest(pois.filter((p) => !visitedPois.has(p.id) && !isPoiLocked(p, profile)), position)
  if (open) return { kind: 'poi', poi: open.item, distanceM: open.distanceM }

  if (step === 'egg') {
    const starter = profile.eggs[0]
    if (starter) return { kind: 'hatch', steps: Math.max(0, starter.stepsRequired - starter.stepsProgress) }
  }
  return null
}

// The nearest of the things, or the first one without a GPS fix.
function nearest<T extends { lat: number; lon: number }>(items: T[], position: PlayerPosition | null) {
  if (items.length === 0) return null
  if (!position) return { item: items[0], distanceM: null }
  let item = items[0]
  let distanceM = Infinity
  for (const it of items) {
    const m = haversineDistance(position.latitude, position.longitude, it.lat, it.lon)
    if (m < distanceM) { item = it; distanceM = m }
  }
  return { item, distanceM }
}

// "320 m" below a kilometre, in steps of 10 m so the number does not flicker. "1.4 km" above.
export function formatDistance(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`
}
