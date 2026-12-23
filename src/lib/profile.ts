import type { Achievement, Claim, CreatureLevelUp, DailyState, Egg, EggTier, FoodCollectResult, FoodItem, FoodNode, FoodSpot, HatchedCreature, PartyMember, PlayerProfile, Poi, PoiTier, Squad, SquadExpedition, ShrineNode, VisitRecord, WeeklyPartyWalk } from '@/types'
import type { FoodDef } from '@/data/foods'
import { FOODS, getFoodDef, randomFood, pickFood, isSnack, foodPowerRequirement } from '@/data/foods'
import { haversineDistance } from '@/lib/mapUtils'
import { hash, poiTier } from '@/lib/places'
import { creatureDefBySpecies, drawCreature, rollEggTier } from '@/data/creatures'
import { DEFAULT_APPEARANCE } from '@/data/cosmetics'
import { withStepGoalMonths } from '@/lib/stepTokens'
import { GUIDE_DONE } from '@/lib/guide'
export { rollEggTier }

// XP needed to go from level N to level N+1
export function xpForNextLevel(level: number): number {
  return level * 100
}

// Apply XP gain, handle level-ups, return updated level + xp
export function applyXp(currentLevel: number, currentXp: number, gained: number) {
  let level = currentLevel
  let xp = currentXp + gained

  while (xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level)
    level++
  }

  return { level, xp }
}

// ─── Creature level system ────────────────────────────────────────────────────

export const CREATURE_BASE_XP = 10
export const CREATURE_LEVEL_CAP = 20

export function xpForCreatureLevel(level: number): number {
  return level * 20
}

export function applyCreatureXp(creature: HatchedCreature, gained: number): HatchedCreature {
  if (creature.level >= CREATURE_LEVEL_CAP) return creature
  let level = creature.level
  let xp = creature.xp + gained
  while (level < CREATURE_LEVEL_CAP && xp >= xpForCreatureLevel(level)) {
    xp -= xpForCreatureLevel(level)
    level++
  }
  if (level >= CREATURE_LEVEL_CAP) xp = 0
  return { ...creature, level, xp }
}

// Streak: did the player also visit yesterday?
// Calendar days are anchored to Singapore time (UTC+8) - the game's home zone -
// so a check-in just before local midnight isn't bucketed into the wrong UTC day.
const SGT_OFFSET_MS = 8 * 3_600_000
export function sgtDayStr(epochMs: number) {
  return new Date(epochMs + SGT_OFFSET_MS).toISOString().slice(0, 10)
}
export function todayStr() {
  return sgtDayStr(Date.now())
}
function yesterdayStr() {
  return sgtDayStr(Date.now() - 24 * 3_600_000)
}

// ─── Streak freeze (shop item - protects the streak across missed days) ────
export const STREAK_FREEZE_MAX = 2
export const STREAK_FREEZE_COST = 40

function daysBetweenDayStrings(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000)
}

export function updateStreak(
  lastVisitDate: string | null,
  currentStreak: number,
  streakFreezes: number,
): { streakDays: number; lastVisitDate: string; freezesUsed: number } {
  const today = todayStr()
  if (lastVisitDate === today) return { streakDays: currentStreak, lastVisitDate, freezesUsed: 0 }
  if (lastVisitDate === yesterdayStr()) return { streakDays: currentStreak + 1, lastVisitDate: today, freezesUsed: 0 }
  if (lastVisitDate) {
    const missedDays = daysBetweenDayStrings(lastVisitDate, today) - 1
    if (missedDays > 0 && missedDays <= streakFreezes) {
      return { streakDays: currentStreak + 1, lastVisitDate: today, freezesUsed: missedDays }
    }
  }
  return { streakDays: 1, lastVisitDate: today, freezesUsed: 0 }
}

// ─── Streak chest (Duolingo-style perfect-week reward) ─────────────────────
export const STREAK_CHEST_INTERVAL = 7

// Highest streak-day milestone reached so far (0, 7, 14, ...). A new chest is
// granted whenever this increases past the profile's last-recorded milestone.
export function streakChestMilestoneFor(streakDays: number): number {
  return Math.floor(streakDays / STREAK_CHEST_INTERVAL) * STREAK_CHEST_INTERVAL
}

export interface StreakChestRewards {
  coins: number
  xp: number
  food: FoodDef | null
  egg: boolean
}

export function rollStreakChestRewards(): StreakChestRewards {
  return {
    coins: Math.round(30 + Math.random() * 50),  // 30-80
    xp: Math.round(20 + Math.random() * 30),      // 20-50
    food: Math.random() < 0.5 ? randomFood() : null,
    egg: Math.random() < 0.25,
  }
}

// ─── Achievement definitions ────────────────────────────────────────────────
export const ACHIEVEMENT_DEFS: Omit<Achievement, 'unlockedAt'>[] = [
  { id: 'first_step',       name: 'First Step',          icon: '👣', description: 'Visit your first landmark' },
  { id: 'explorer',         name: 'Explorer',            icon: '🗺️', description: 'Visit 5 landmarks' },
  { id: 'history_buff',     name: 'History Buff',        icon: '📜', description: 'Visit 10 landmarks' },
  { id: 'wanderer',         name: 'Wanderer',            icon: '🚶', description: 'Visit 25 landmarks' },
  { id: 'legend',           name: 'Legend of Singapore', icon: '🦁', description: 'Visit 50 landmarks' },
  { id: 'complete',         name: 'Complete Explorer',   icon: '🏆', description: 'Visit all 100 landmarks' },
  { id: 'nature_lover',     name: 'Nature Lover',        icon: '🌿', description: 'Visit 5 nature sites' },
  { id: 'heritage_hunter',  name: 'Heritage Hunter',     icon: '🏛', description: 'Visit 10 heritage sites' },
  { id: 'devout',           name: 'Devout',              icon: '🕌', description: 'Visit 5 religious sites' },
  { id: 'museum_goer',      name: 'Museum Goer',         icon: '🎨', description: 'Visit 3 museum or arts places' },
  { id: 'streak_3',         name: 'On a Roll',           icon: '🔥', description: 'Check in 3 days in a row' },
  { id: 'streak_7',         name: 'Week Warrior',        icon: '⚡', description: 'Check in 7 days in a row' },
  { id: 'level_5',          name: 'Rising Explorer',     icon: '⭐', description: 'Reach level 5' },
  { id: 'level_10',         name: 'Seasoned Explorer',   icon: '🌟', description: 'Reach level 10' },
  { id: 'steps_day',        name: 'Ten Thousand',        icon: '👟', description: 'Walk 10,000 steps in one day' },
  { id: 'steps_week',       name: 'Steady Stride',       icon: '🥾', description: 'Walk 10,000 steps a day, 7 days in a row' },
  { id: 'steps_month',      name: 'Month of Miles',      icon: '🗓️', description: 'Walk 100,000 steps in one month' },
]

export function buildInitialAchievements(): Achievement[] {
  return ACHIEVEMENT_DEFS.map((def) => ({ ...def, unlockedAt: null }))
}

// A save keeps the list of achievements that existed when it was made. This
// adds each new one, and keeps the unlock dates of the old ones.
function withAllAchievements(saved: Achievement[]): Achievement[] {
  const byId = new Map(saved.map((a) => [a.id, a]))
  const known = ACHIEVEMENT_DEFS.map((def) => ({ ...def, unlockedAt: byId.get(def.id)?.unlockedAt ?? null }))
  return [...known, ...saved.filter((a) => !ACHIEVEMENT_DEFS.some((def) => def.id === a.id))]
}

const STEP_BADGE_MONTH = 100_000

// The longest run of days in a row with the daily step goal.
function longestGoalRun(dailySteps: Record<string, number>): number {
  const days = Object.keys(dailySteps).filter((d) => dailySteps[d] >= DAILY_STEP_GOAL).sort()
  let best = 0
  let run = 0
  let prev = 0
  for (const d of days) {
    const t = Date.parse(`${d}T00:00:00Z`)
    run = t - prev === 86_400_000 ? run + 1 : 1
    prev = t
    best = Math.max(best, run)
  }
  return best
}

function bestMonthSteps(dailySteps: Record<string, number>): number {
  const months = new Map<string, number>()
  for (const [d, steps] of Object.entries(dailySteps)) months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + steps)
  return Math.max(0, ...months.values())
}

export interface FriendAchievement extends Omit<Achievement, 'unlockedAt'> {
  unlocked: boolean
}

// We only sync which achievement ids a friend has unlocked (not exact unlock
// dates - that's more sync traffic than it's worth), so reconstruct their
// grid from the same static defs used for the local player.
export function friendAchievementList(unlockedIds: string[]): FriendAchievement[] {
  return ACHIEVEMENT_DEFS.map((def) => ({ ...def, unlocked: unlockedIds.includes(def.id) }))
}

export function checkAchievements(
  achievements: Achievement[],
  history: VisitRecord[],
  level: number,
  streak: number,
  dailySteps: Record<string, number>,
): Achievement[] {
  const total = history.length
  const byCategory = (cat: string) => history.filter((v) => v.poiCategory === cat).length

  const conditions: Record<string, boolean> = {
    first_step:      total >= 1,
    explorer:        total >= 5,
    history_buff:    total >= 10,
    wanderer:        total >= 25,
    legend:          total >= 50,
    complete:        total >= 100,
    nature_lover:    byCategory('nature') >= 5,
    heritage_hunter: byCategory('heritage') >= 10,
    devout:          byCategory('religious') >= 5,
    museum_goer:     byCategory('arts') >= 3,
    streak_3:        streak >= 3,
    streak_7:        streak >= 7,
    level_5:         level >= 5,
    level_10:        level >= 10,
    steps_day:       Object.values(dailySteps).some((n) => n >= DAILY_STEP_GOAL),
    steps_week:      longestGoalRun(dailySteps) >= 7,
    steps_month:     bestMonthSteps(dailySteps) >= STEP_BADGE_MONTH,
  }

  const now = new Date().toISOString()
  return achievements.map((a) =>
    !a.unlockedAt && conditions[a.id] ? { ...a, unlockedAt: now } : a,
  )
}

// ─── Egg / Creature system ───────────────────────────────────────────────────

export const MAX_EGG_SLOTS = 3

// ── Creature storage cap (Pikmin-Bloom-style) ───────────────────────────────
// Cap grows with level; the shop adds a stored bonus on top.
export const CREATURE_SLOTS_BASE = 6
export const CREATURE_SLOTS_PER_LEVEL = 2
export function creatureCap(level: number, bonus: number): number {
  return CREATURE_SLOTS_BASE + Math.max(0, level - 1) * CREATURE_SLOTS_PER_LEVEL + bonus
}

// ── Shop ─────────────────────────────────────────────────────────────────────
export const MAX_EGG_SLOTS_CAP = 6
export const CREATURE_SLOT_CHUNK = 3
export function creatureSlotsCost(bonus: number): number {
  return 50 + 50 * (bonus / CREATURE_SLOT_CHUNK) // 50, 100, 150, …
}
export function eggSlotCost(currentMax: number): number {
  return 100 * (currentMax - MAX_EGG_SLOTS + 1) // 100, 200, 300, …
}

export const TIER_STEPS: Record<EggTier, number> = { common: 100, rare: 1000, epic: 5000 }
export const SHINY_CHANCE = 0.01

const TIER_RANK: Record<EggTier, number> = { common: 0, rare: 1, epic: 2 }

// `floor` is the least tier that the egg can have, such as for a passport goal.
export function createEggFor(poiId: string, poiName: string, category: string, floor: EggTier = 'common'): Egg {
  const rolled = rollEggTier(category)
  const tier = TIER_RANK[rolled] >= TIER_RANK[floor] ? rolled : floor
  return {
    id: `egg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    poiId,
    poiName,
    poiCategory: category,
    tier,
    stepsRequired: TIER_STEPS[tier],
    stepsProgress: 0,
    acquiredAt: new Date().toISOString(),
  }
}

export function createEgg(poi: Poi): Egg {
  return createEggFor(poi.id, poi.name, poi.category ?? '')
}

// Every new profile starts with one common egg, so a player far from any place
// still hatches a creature on the first walk. Its origin shows as the translated
// key creatures_starter_egg, not as poiName. See GameDesign.md "Starter egg".
export const STARTER_EGG_ID = 'starter'

export function createStarterEgg(): Egg {
  return { ...createEggFor(STARTER_EGG_ID, 'Starter egg', 'landmark'), tier: 'common', stepsRequired: TIER_STEPS.common }
}

// The chance that a check-in gives an egg. A landmark and an event always do.
// A small place gives one now and then, so the egg slots do not fill in one street.
const EGG_CHANCE: Record<PoiTier, number> = { landmark: 1, marker: 0.35, spot: 0.1 }
export function eggChance(poi: Poi): number {
  return poi.kind === 'temporary' ? 1 : EGG_CHANCE[poiTier(poi)]
}

// Coins for the last stop of the trail of the week.
export const TRAIL_BONUS_COINS = 60

// What the player already took on `dateKey`. A new day starts with nothing taken.
export function dailyFor(profile: PlayerProfile, dateKey: string): DailyState {
  return profile.daily.date === dateKey ? profile.daily : { date: dateKey, finds: [], foodSpots: [] }
}

export function hatchEgg(egg: Egg): HatchedCreature {
  const def = drawCreature(egg.poiCategory, egg.tier)
  const isShiny = egg.isShiny ?? Math.random() < SHINY_CHANCE
  return {
    id: `creature_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    species: def.species,
    emoji: def.emoji,
    creatureType: def.type,
    isShiny,
    poiOriginId: egg.poiId,
    poiOriginName: egg.poiName,
    poiCategory: egg.poiCategory,
    hatchedAt: new Date().toISOString(),
    level: 1,
    xp: 0,
  }
}

export function isEggReady(egg: Egg): boolean {
  return egg.stepsProgress >= egg.stepsRequired
}

// Advance all eggs by stepDelta steps. Eggs that reach their step requirement stay in
// the list as "ready" - hatching itself is a separate, player-triggered action.
export function advanceEggs(eggs: Egg[], stepDelta: number): Egg[] {
  return eggs.map((egg) => ({ ...egg, stepsProgress: egg.stepsProgress + stepDelta }))
}

export function creatureName(c: HatchedCreature): string {
  const base = c.nickname?.trim() || c.species
  return c.isShiny ? `✨ ${base}` : base
}

// ─── Squad system ─────────────────────────────────────────────────────────────

export const MAX_SQUADS = 3
export const SQUAD_SLOTS = 4

export function createEmptySquads(): Squad[] {
  return Array.from({ length: MAX_SQUADS }, (_, i) => ({
    id: `squad_${i + 1}`,
    name: `Squad ${i + 1}`,
    slots: Array<string | null>(SQUAD_SLOTS).fill(null),
    expedition: null,
  }))
}

// Duration scales with how far the squad has to travel. DEV-tuned so nearby trips
// finish in ~half a minute and the longest cross-island trip caps at a few minutes;
// raise these for production (idle reward over hours).
const EXPEDITION_BASE_MS = 20_000
const EXPEDITION_MS_PER_KM = 8_000
const EXPEDITION_MAX_MS = 6 * 60_000

export function expeditionDurationMs(distanceM: number): number {
  return Math.round(Math.min(EXPEDITION_MAX_MS, EXPEDITION_BASE_MS + (distanceM / 1000) * EXPEDITION_MS_PER_KM))
}

// ─── Food expeditions (Pikmin-style per-creature dispatch) ──────────────────────

// Most creatures you can send to a single food node.
export const MAX_FOOD_CREATURES = 2

// A creature's contribution toward a food node's power requirement. A fresh creature
// is worth 5, which clears a snack alone. Two of them (10) clear a basic or a main
// dish. Food requirements are 5 / 8 / 10 / 14 (see foodPowerRequirement).
export function creaturePower(c: HatchedCreature): number {
  return c.level * 5
}

// The least power that any dish other than a snack needs.
const MIN_DISH_POWER = Math.min(...FOODS.filter((f) => !isSnack(f.id)).map((f) => foodPowerRequirement(f.id)))

// True for a new player whose best team clears only a snack, such as a player
// with the starter creature only. spawnFoodNodes then keeps a snack near them.
export function onlySnacksInReach(creatures: HatchedCreature[]): boolean {
  return bestFoodTeamPower(creatures) < MIN_DISH_POWER
}

// The power of the strongest team that a food node takes.
export function bestFoodTeamPower(creatures: HatchedCreature[]): number {
  const best = creatures.map(creaturePower).sort((a, b) => b - a).slice(0, MAX_FOOD_CREATURES)
  return best.reduce((sum, p) => sum + p, 0)
}

// More creatures finish the trip faster: full duration solo, halved with two, etc.
export function foodExpeditionDurationMs(distanceM: number, creatureCount: number): number {
  const base = expeditionDurationMs(distanceM)
  return Math.max(15_000, Math.round(base / Math.max(1, creatureCount)))
}

const EXPEDITION_BASE_XP = 25
const EXPEDITION_BASE_COINS = 10
export const EXPEDITION_EGG_CHANCE = 0.4

// Reward multiplier: matching members contribute +0.25 × (1 + (level−1) × 0.05),
// so higher-level creatures amplify check-in and expedition rewards more.
export function affinityMultiplier(
  squad: Squad | undefined,
  category: string,
  creaturesById: Map<string, HatchedCreature>,
): number {
  if (!squad) return 1
  const contribution = squad.slots.reduce((sum, id) => {
    const c = id ? creaturesById.get(id) : undefined
    if (!c || c.poiCategory !== category) return sum
    return sum + 0.25 * (1 + (c.level - 1) * 0.05)
  }, 0)
  return 1 + contribution
}

export function isAway(squad: Squad): boolean {
  return squad.expedition !== null
}

// ── Claimed landmarks (light, solo "areas of control") ───────────────────────
// DEV-tuned rate so holdings are testable in a minute or two; lower for production.
const CLAIM_COINS_PER_MIN = 3
const CLAIM_MAX_COINS = 150

// Coins accrued since last collection, scaled by the claim's affinity, capped.
export function claimPendingCoins(claim: Claim, now: number): number {
  const minutes = (now - new Date(claim.lastCollectedAt).getTime()) / 60_000
  return Math.floor(Math.min(CLAIM_MAX_COINS, minutes * CLAIM_COINS_PER_MIN * claim.affinity))
}

export function hasReturned(exp: SquadExpedition, now: number): boolean {
  return now >= new Date(exp.returnsAt).getTime()
}

// XP + coins earned when an expedition is collected, scaled by type affinity to the
// target. Coins carry a random spread so payouts feel varied.
export function rollExpeditionPayout(
  squad: Squad,
  creaturesById: Map<string, HatchedCreature>,
): { xp: number; coins: number } {
  if (!squad.expedition) return { xp: 0, coins: 0 }
  const mult = affinityMultiplier(squad, squad.expedition.poiCategory, creaturesById)
  const xp = Math.round(EXPEDITION_BASE_XP * mult)
  const coins = Math.round((EXPEDITION_BASE_COINS + Math.random() * EXPEDITION_BASE_COINS) * mult)
  return { xp, coins }
}

// ─── Food nodes (map markers for expeditions) ────────────────────────────────

export const MAX_FOOD_NODES = 15

// Small deterministic lat/lon offset per POI so the food marker sits slightly
// apart from the POI pin. Stable across sessions (same seed → same offset).
function deterministicOffset(seed: string): { dlat: number; dlon: number } {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0
  return {
    dlat: ((h & 0xff) - 128) / 128 * 0.0003,      // ≈ ±33 m
    dlon: (((h >> 8) & 0xff) - 128) / 128 * 0.0003,
  }
}

// How many idle food nodes show near the player.
export const LOCAL_FOOD_NODES = 5
const FOOD_RADIUS_M = 1500
// The nodes of a day come from this many nearest spots, so they change each day.
const FOOD_POOL = 10
// Far from every food spot, the nearest few still get a node.
const FOOD_POOL_MIN = 3

// Food shows at hawker centres and kopitiams near `focus`: the player, or the
// middle of the map without a GPS fix. The spots and the dish change each day.
// `doneSpotIds` holds the spots whose node the player already collected today.
// A node with creatures on the way stays, wherever it is. With `needSnack`, the
// nearest idle node becomes a snack if no idle node is one.
export function spawnFoodNodes(
  spots: FoodSpot[],
  existing: FoodNode[],
  focus: { lat: number; lon: number } | null,
  dateKey: string,
  doneSpotIds: string[],
  needSnack = false,
): FoodNode[] {
  if (!focus) return existing
  const away = (p: { lat: number; lon: number }) => haversineDistance(focus.lat, focus.lon, p.lat, p.lon)
  // An idle node follows its spot, so a node from an older build moves off a pin.
  const spotById = new Map(spots.map((s) => [s.id, s]))
  const kept = existing
    .filter((n) =>
      n.expedition ||
      (sgtDayStr(new Date(n.spawnedAt).getTime()) === dateKey && away(n) <= FOOD_RADIUS_M * 2),
    )
    .map((n) => {
      const spot = spotById.get(n.poiId)
      return !n.expedition && spot && (spot.lat !== n.lat || spot.lon !== n.lon) ? { ...n, lat: spot.lat, lon: spot.lon } : n
    })
  const idle = kept.filter((n) => !n.expedition).length
  const room = Math.min(LOCAL_FOOD_NODES - idle, MAX_FOOD_NODES - kept.length)
  if (room <= 0) return needSnack ? withSnack(kept, away, dateKey) : kept

  const byDistance = spots.map((spot) => ({ spot, m: away(spot) })).sort((a, b) => a.m - b.m)
  let pool = byDistance.filter((s) => s.m <= FOOD_RADIUS_M).slice(0, FOOD_POOL)
  if (pool.length < FOOD_POOL_MIN) pool = byDistance.slice(0, FOOD_POOL_MIN)

  const blocked = new Set([...kept.map((n) => n.poiId), ...doneSpotIds])
  const chosen = pool
    .map((s) => s.spot)
    .filter((spot) => !blocked.has(spot.id))
    .sort((a, b) => hash(`${dateKey}|${a.id}`) - hash(`${dateKey}|${b.id}`))
    .slice(0, room)
  const fresh: FoodNode[] = chosen.map((spot) => ({
    id: `fn_${spot.id}_${dateKey}`,
    foodId: pickFood(hash(`${dateKey}|${spot.id}|food`)).id,
    lat: spot.lat,
    lon: spot.lon,
    poiId: spot.id,
    poiName: spot.name,
    poiCategory: 'landmark',
    spawnedAt: new Date().toISOString(),
  }))
  const all = [...kept, ...fresh]
  return needSnack ? withSnack(all, away, dateKey) : all
}

const SNACKS = FOODS.filter((f) => isSnack(f.id))

function withSnack(nodes: FoodNode[], away: (p: { lat: number; lon: number }) => number, dateKey: string): FoodNode[] {
  const idle = nodes.filter((n) => !n.expedition)
  if (idle.length === 0 || idle.some((n) => isSnack(n.foodId))) return nodes
  const nearest = idle.reduce((a, b) => (away(b) < away(a) ? b : a))
  const foodId = pickFood(hash(`${dateKey}|${nearest.poiId}|snack`), SNACKS).id
  return nodes.map((n) => (n === nearest ? { ...n, foodId } : n))
}

// ─── Lost Lore ───────────────────────────────────────────────────────────────
// Creatures search a landmark for its story and bring home a lore card. There
// is no battle and no fail: a team without the power cannot set out, and every
// search that returns pays. The code and the save still call a search node a
// shrine, after the Guardian Shrine that it replaced on 2026-12-11.

// The categories that hold lore, and the power that a search needs. Every
// landmark has a written story, so a town park or a hawker centre holds lore
// too, and the heartlands get as much as the city centre. A place of worship
// holds none: the game sends no creatures to search a real one.
const LORE_CATEGORIES: Record<string, number> = {
  arts: 20,
  food: 20,
  nature: 25,
  landmark: 25,
  heritage: 30,
}
// Lore shows near the player: within this distance of the focus, and no two
// nodes closer than LORE_SPACING_M, so one street does not take every node.
export const LORE_RADIUS_M = 5000
const LORE_SPACING_M = 300
export const MAX_SHRINE_NODES = 8
export const MAX_SHRINE_CREATURES = 4
export const SHRINE_DURATION_MS = import.meta.env.DEV ? 60_000 : 2 * 3_600_000
// A found lore node stays on the map for this long, then a new one appears.
export const LORE_FOUND_MS = 24 * 3_600_000
export const LORE_COINS_MIN = 40
export const LORE_COINS_MAX = 80
export const LORE_XP = 50
export const LORE_CREATURE_XP = 20
export const LORE_EGG_CHANCE = 0.6

export function isLoreCategory(category: string | undefined): boolean {
  return !!category && category in LORE_CATEGORIES
}

export function shrineDifficulty(category: string): number {
  return LORE_CATEGORIES[category] ?? 30
}

export function solveLoreResult(
  creatures: HatchedCreature[],
): { coins: number; xp: number; egg: boolean; levelUps: CreatureLevelUp[] } {
  const coins = Math.round(LORE_COINS_MIN + Math.random() * (LORE_COINS_MAX - LORE_COINS_MIN))
  const egg = Math.random() < LORE_EGG_CHANCE
  const levelUps: CreatureLevelUp[] = []
  for (const c of creatures) {
    const updated = applyCreatureXp(c, LORE_CREATURE_XP)
    if (updated.level > c.level) levelUps.push({ creatureId: c.id, species: c.species, fromLevel: c.level, newLevel: updated.level })
  }
  return { coins, xp: LORE_XP, egg, levelUps }
}

// A node keeps its place while creatures are on the way. Otherwise it goes away
// when its lore was found more than LORE_FOUND_MS ago, when its landmark no
// longer holds lore, or when the player is more than LORE_RADIUS_M away. New
// nodes go to the nearest landmarks around the focus, and a landmark whose
// card the player lacks comes first.
export function spawnShrineNodes(
  pois: Poi[],
  existing: ShrineNode[],
  ownedCards: Set<string> = new Set(),
  focus: { lat: number; lon: number } | null = null,
  now = Date.now(),
): ShrineNode[] {
  const poiById = new Map(pois.map((p) => [p.id, p]))
  const away = (p: { lat: number; lon: number }) => (focus ? haversineDistance(focus.lat, focus.lon, p.lat, p.lon) : 0)
  const kept: ShrineNode[] = []
  for (const node of existing) {
    if (node.expedition) {
      kept.push(node)
      continue
    }
    const found = node.clearedUntil != null
    if (found && now >= new Date(node.clearedUntil!).getTime()) continue
    if (!found && !isLoreCategory(node.poiCategory)) continue
    const poi = poiById.get(node.poiId)
    if (!poi) continue
    if (!found && away(poi) > LORE_RADIUS_M) continue
    const { dlat, dlon } = deterministicOffset(poi.id + '_shrine')
    kept.push({ ...node, lat: poi.lat + dlat, lon: poi.lon + dlon, poiName: poi.name })
  }
  if (kept.length >= MAX_SHRINE_NODES || !focus) return kept

  const occupied = new Set(kept.map((n) => n.poiId))
  const candidates = pois
    .filter((p) => !occupied.has(p.id) && isLoreCategory(p.category) && away(p) <= LORE_RADIUS_M)
    .map((p) => ({ p, owned: ownedCards.has(p.id) ? 1 : 0, d: away(p) }))
    .sort((a, b) => a.owned - b.owned || a.d - b.d)
  const taken: { lat: number; lon: number }[] = kept.map((n) => poiById.get(n.poiId) ?? n)
  const newNodes: ShrineNode[] = []
  for (const { p: poi } of candidates) {
    if (kept.length + newNodes.length >= MAX_SHRINE_NODES) break
    if (taken.some((t) => haversineDistance(t.lat, t.lon, poi.lat, poi.lon) < LORE_SPACING_M)) continue
    taken.push(poi)
    const { dlat, dlon } = deterministicOffset(poi.id + '_shrine')
    newNodes.push({
      id: `sn_${poi.id}_${now + newNodes.length}`,
      poiId: poi.id,
      poiName: poi.name,
      poiCategory: poi.category ?? 'heritage',
      lat: poi.lat + dlat,
      lon: poi.lon + dlon,
      difficulty: shrineDifficulty(poi.category ?? ''),
      spawnedAt: new Date(now).toISOString(),
    })
  }
  return [...kept, ...newNodes]
}

export function makeFoodItem(foodId: string): FoodItem {
  return { id: `food_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, foodId, acquiredAt: new Date().toISOString() }
}

// Collects every food node whose creatures are home at `now`, or only the
// nodes in `onlyIds`: the food goes to the pantry, each creature gets the
// food's XP, and the node leaves the map. Pure, so the caller can run it on
// the newest profile. A node whose food is unknown stays as it is.
export function collectReturnedFood(
  profile: PlayerProfile,
  now: number,
  onlyIds?: ReadonlySet<string>,
): { profile: PlayerProfile; results: FoodCollectResult[] } {
  const home = profile.foodNodes.filter((n) =>
    n.expedition
    && now >= new Date(n.expedition.returnsAt).getTime()
    && getFoodDef(n.foodId)
    && (!onlyIds || onlyIds.has(n.id)))
  if (home.length === 0) return { profile, results: [] }

  let hatchedCreatures = profile.hatchedCreatures
  const foodInventory = [...profile.foodInventory]
  const results: FoodCollectResult[] = []
  for (const node of home) {
    const def = getFoodDef(node.foodId)!
    const members = new Set(node.expedition!.creatureIds)
    const levelUps: CreatureLevelUp[] = []
    hatchedCreatures = hatchedCreatures.map((c) => {
      if (!members.has(c.id)) return c
      const updated = applyCreatureXp(c, def.xp)
      if (updated.level > c.level) levelUps.push({ creatureId: c.id, species: c.species, fromLevel: c.level, newLevel: updated.level })
      return updated
    })
    foodInventory.push(makeFoodItem(node.foodId))
    results.push({ food: { id: def.id, name: def.name, emoji: def.emoji }, levelUps })
  }

  const collected = new Set(home.map((n) => n.id))
  // A spot gives no second node today.
  const today = dailyFor(profile, todayStr())
  const daily = { ...today, foodSpots: [...today.foodSpots, ...home.map((n) => n.poiId)] }
  return {
    profile: { ...profile, hatchedCreatures, foodInventory, foodNodes: profile.foodNodes.filter((n) => !collected.has(n.id)), daily },
    results,
  }
}

// ─── Player level-up rewards ─────────────────────────────────────────────────

export type LevelReward =
  | { type: 'coins'; amount: number }
  | { type: 'egg_slot' }
  | { type: 'creature_slots'; amount: number }

export function levelRewardsFor(level: number): LevelReward[] {
  const rewards: LevelReward[] = []
  rewards.push({ type: 'coins', amount: Math.floor(25 + level * 25) })
  if (level % 4 === 0) rewards.push({ type: 'egg_slot' })
  if (level % 5 === 0) rewards.push({ type: 'creature_slots', amount: 3 })
  return rewards
}

export function applyLevelRewards(
  profile: PlayerProfile,
  rewards: LevelReward[],
): Pick<PlayerProfile, 'coins' | 'maxEggSlots' | 'bonusCreatureSlots'> {
  let { coins, maxEggSlots, bonusCreatureSlots } = profile
  for (const r of rewards) {
    if (r.type === 'coins') coins += r.amount
    else if (r.type === 'egg_slot') maxEggSlots = Math.min(MAX_EGG_SLOTS_CAP, maxEggSlots + 1)
    else if (r.type === 'creature_slots') bonusCreatureSlots += r.amount
  }
  return { coins, maxEggSlots, bonusCreatureSlots }
}

// ─── localStorage persistence ────────────────────────────────────────────────
const STORAGE_KEY = 'lorewalk_profile'

// Fills in every field a save from an older build lacks. Both the local save
// and a cloud save from another device go through this, because either one
// can come from a build that is older than this one.

// An older roster held species that no longer exist, such as the Stonewarden
// statue and the Luminary. The app has no model for them, so they showed as a
// bare emoji. Each becomes the Singapore critter of its POI category and keeps
// its id, level, XP, nickname, and shine.
const RETIRED_SPECIES_TO: Record<string, string> = {
  heritage: 'Kampung Chicken',
  landmark: 'Uwu-bird ♀',
  arts: 'Uwu-bird ♀',
  religious: 'Uwu-bird ♀',
  nature: 'Cicada',
  food: 'Javan Myna',
}

// Species that only changed their name. The first critter build called the
// black male koel "Asian Koel" and the brown female "Speckled Koel". On
// 2026-12-11 the koels took the name that Singaporeans use: the uwu bird.
const RENAMED_SPECIES: Record<string, string> = {
  'Asian Koel': 'Uwu-bird ♂',
  'Speckled Koel': 'Uwu-bird ♀',
  'Asian Koel ♂': 'Uwu-bird ♂',
  'Asian Koel ♀': 'Uwu-bird ♀',
}

// On 2026-12-14 the common cats went from 13 to 6, one for each category, so
// the collection is not all cats. Each cut cat becomes the kept cat closest to
// its colour, and keeps its level and XP.
const MERGED_CATS: Record<string, string> = {
  'Tabby Cat': 'Orange Cat',
  'Calico Cat': 'Orange Cat',
  'Brown Cat': 'Kopi Cat',
  'Tortoiseshell Cat': 'Kopi Cat',
  'Cream Cat': 'White Cat',
  'Siamese Cat': 'White Cat',
  'Tuxedo Cat': 'Black Cat',
}

function migrateRetiredSpecies(c: HatchedCreature): HatchedCreature {
  if (creatureDefBySpecies(c.species)) return c
  const def = creatureDefBySpecies(RENAMED_SPECIES[c.species] ?? MERGED_CATS[c.species] ?? RETIRED_SPECIES_TO[c.poiCategory] ?? 'Cicada')
  if (!def) return c
  return { ...c, species: def.species, emoji: def.emoji, creatureType: def.type }
}

// Museum and Arts became one category on 2026-11-29, under the id 'arts'. An
// older save still holds 'museum' on its eggs, creatures, visits, and nodes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mergeMuseumIntoArts(p: any): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const one = (x: any) => (x?.poiCategory === 'museum' ? { ...x, poiCategory: 'arts' } : x)
  const all = (list: unknown) => (Array.isArray(list) ? list.map(one) : list)
  return {
    ...p,
    eggs: all(p.eggs),
    hatchedCreatures: all(p.hatchedCreatures),
    visitHistory: all(p.visitHistory),
    foodNodes: all(p.foodNodes),
    shrineNodes: all(p.shrineNodes),
    claims: all(p.claims),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    squads: Array.isArray(p.squads) ? p.squads.map((s: any) => (s?.expedition ? { ...s, expedition: one(s.expedition) } : s)) : p.squads,
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeProfile(parsed: any): PlayerProfile {
  // A goal month counts at the load too: the steps can come from a second device.
  return withStepGoalMonths(normalizeFields(parsed))
}

// The shapes of older saves, before each migration below.
type SavedCreature = HatchedCreature & { bondLevel?: number }
type SavedEgg = Egg & { tier?: EggTier }
type SavedNode = { lat?: unknown; lon?: unknown }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeFields(saved: any): PlayerProfile {
  const parsed = mergeMuseumIntoArts(saved)
  const squads = parsed.squads ?? createEmptySquads()
  // Migrate bondLevel → level + xp for saves created before the level system.
  const hatchedCreatures = (parsed.hatchedCreatures ?? []).map((c: SavedCreature) => {
    if (c.level !== undefined) return migrateRetiredSpecies(c as HatchedCreature)
    const { bondLevel, ...rest } = c
    return migrateRetiredSpecies({ ...rest, level: bondLevel ?? 1, xp: 0 } as HatchedCreature)
  })
  const eggs: Egg[] = (parsed.eggs ?? []).map((e: SavedEgg) => {
    // Migrate pre-steps saves: rename visitsRequired/visitsProgress → steps fields
    if (e.stepsRequired !== undefined) return e as Egg
    const tier: EggTier = e.tier ?? 'common'
    return {
      ...e,
      stepsRequired: TIER_STEPS[tier] ?? TIER_STEPS.common,
      stepsProgress: 0,
      visitsRequired: undefined,
      visitsProgress: undefined,
    } as Egg
  })
  return {
    ...parsed,
    // Every list field gets a default. A profile without one, from an older
    // build or a broken save, crashed the app at the start with a blank screen.
    visitHistory: Array.isArray(parsed.visitHistory) ? parsed.visitHistory : [],
    achievements: withAllAchievements(Array.isArray(parsed.achievements) ? parsed.achievements : []),
    eggs,
    hatchedCreatures,
    foodInventory: parsed.foodInventory ?? [],
    foodNodes: (parsed.foodNodes ?? []).filter((n: SavedNode) =>
      typeof n.lat === 'number' && isFinite(n.lat) &&
      typeof n.lon === 'number' && isFinite(n.lon),
    ),
    shrineNodes: (parsed.shrineNodes ?? []).filter((n: SavedNode) =>
      typeof n.lat === 'number' && isFinite(n.lat) &&
      typeof n.lon === 'number' && isFinite(n.lon),
    ),
    maxEggSlots: parsed.maxEggSlots ?? MAX_EGG_SLOTS,
    bonusCreatureSlots: parsed.bonusCreatureSlots ?? 0,
    squads,
    activeSquadId: parsed.activeSquadId ?? squads[0]?.id ?? null,
    coins: parsed.coins ?? 0,
    coinGrantsApplied: parsed.coinGrantsApplied ?? [],
    tickets: parsed.tickets ?? 0,
    claims: parsed.claims ?? [],
    passportClaims: parsed.passportClaims ?? {},
    invitesIn: Array.isArray(parsed.invitesIn) ? parsed.invitesIn : [],
    invitesOut: Array.isArray(parsed.invitesOut) ? parsed.invitesOut : [],
    loreCards: Array.isArray(parsed.loreCards) ? parsed.loreCards : [],
    // A save from before the guide belongs to a player who knows the game.
    guide: parsed.guide?.step ? { ...parsed.guide, fed: parsed.guide.fed ?? parsed.guide.step === 'done' } : GUIDE_DONE,
    weeklyWalk: parsed.weeklyWalk ?? null,
    dailySteps: parsed.dailySteps ?? {},
    isPremium: parsed.isPremium ?? false,
    premiumInterval: parsed.premiumInterval ?? null,
    dailyMotivationNotifications: parsed.dailyMotivationNotifications ?? false,
    partyWalkNotifications: parsed.partyWalkNotifications ?? false,
    challengesNotifications: parsed.challengesNotifications ?? false,
    friendsAndGiftsNotifications: parsed.friendsAndGiftsNotifications ?? false,
    latestNewsNotifications: parsed.latestNewsNotifications ?? false,
    tripNotifications: parsed.tripNotifications ?? true,
    lastReadNewsAt: parsed.lastReadNewsAt ?? null,
    daily: {
      date: parsed.daily?.date ?? '',
      finds: parsed.daily?.finds ?? [],
      foodSpots: parsed.daily?.foodSpots ?? [],
    },
    trailBonusWeek: parsed.trailBonusWeek ?? null,
    stepGoalMonths: parsed.stepGoalMonths ?? [],
    // A token from before 2026-12-20 counted goal months and carries a milestone.
    // Only dev builds could claim one, so it goes.
    stepTokens: (parsed.stepTokens ?? []).filter((t: { milestone?: number }) => t.milestone === undefined),
    pendingStreakChest: parsed.pendingStreakChest ?? false,
    // Saves from before this feature existed start at their current milestone
    // rather than retroactively granting a chest for streak days already banked.
    streakChestMilestone: parsed.streakChestMilestone ?? streakChestMilestoneFor(parsed.streakDays ?? 0),
    streakFreezes: parsed.streakFreezes ?? 0,
    // Merged so saves from before a field existed (such as bodyId) pick up its default.
    appearance: { ...DEFAULT_APPEARANCE, ...parsed.appearance },
  }
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      // A save from an older build comes back in its current form, such as a
      // renamed species. Write that form back, so the stored copy matches.
      const profile = normalizeProfile(JSON.parse(raw))
      const current = JSON.stringify(profile)
      if (current !== raw && !saveLocked) localStorage.setItem(STORAGE_KEY, current)
      return profile
    }
  } catch { /* ignore */ }

  // Store a new guest at once, so the guest id stays the same on the next start
  // even when the player does nothing before then.
  const fresh: PlayerProfile = {
    id: `guest_${Date.now()}`,
    displayName: 'Explorer',
    level: 1,
    xp: 0,
    totalXp: 0,
    visitHistory: [],
    achievements: buildInitialAchievements(),
    createdAt: new Date().toISOString(),
    lastVisitDate: null,
    streakDays: 0,
    pendingStreakChest: false,
    streakChestMilestone: 0,
    streakFreezes: 0,
    eggs: [createStarterEgg()],
    hatchedCreatures: [],
    foodInventory: [],
    foodNodes: [],
    shrineNodes: [],
    maxEggSlots: MAX_EGG_SLOTS,
    bonusCreatureSlots: 0,
    squads: createEmptySquads(),
    activeSquadId: 'squad_1',
    coins: 0,
    coinGrantsApplied: [],
    tickets: 0,
    claims: [],
    passportClaims: {},
    invitesIn: [],
    invitesOut: [],
    loreCards: [],
    guide: { step: 'egg', seen: null, at: new Date().toISOString(), fed: false },
    weeklyWalk: null,
    dailySteps: {},
    isPremium: false,
    premiumInterval: null,
    dailyMotivationNotifications: false,
    partyWalkNotifications: false,
    challengesNotifications: false,
    friendsAndGiftsNotifications: false,
    latestNewsNotifications: false,
    tripNotifications: true,
    lastReadNewsAt: null,
    appearance: DEFAULT_APPEARANCE,
    daily: { date: '', finds: [], foodSpots: [] },
    trailBonusWeek: null,
    stepGoalMonths: [],
    stepTokens: [],
  }
  try { saveProfile(fresh) } catch { /* storage may be full or off */ }
  return fresh
}

// Premium entitlement gate for premium_only POIs. Client-side only: fine while
// isPremium is a local dev toggle, but must move to a server-verified check
// (Supabase profiles row + purchase receipt) before this gates anything real.
export function isPoiLocked(poi: Poi, profile: PlayerProfile): boolean {
  return !!poi.premiumOnly && !profile.isPremium
}

// Target steps for a full daily ring - journal calendar and the map HUD ring
// around the step counter both read off this. Matches Google Fit's default.
export const DAILY_STEP_GOAL = 10_000

// The weekly party walk opens at this level. A player who already has a walk
// keeps it, so a level rule that arrives later takes nothing away.
export const WEEKLY_WALK_UNLOCK_LEVEL = 5
export function isWeeklyWalkLocked(profile: PlayerProfile): boolean {
  return profile.level < WEEKLY_WALK_UNLOCK_LEVEL && !profile.weeklyWalk
}

// Local (not UTC) YYYY-MM-DD, so calendar days match the player's wall clock.
export function localDateKey(d: Date): string {
  const p = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// Set by clearLocalPlayerData. The app reloads right after, but an effect
// that is still in flight must not write the deleted profile back first.
let saveLocked = false

export function saveProfile(profile: PlayerProfile) {
  if (saveLocked) return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile))
}

// Removes what this device holds about the player, for an account deletion.
// The settings stay: language, volume, and connection mode are not player data.
// The caller must reload the app, because the profile in memory is still there.
export function clearLocalPlayerData() {
  saveLocked = true
  for (const key of [
    STORAGE_KEY, STEPS_APPLIED_KEY,
    'lorewalk.cloudSave', 'lorewalk.steps', 'lorewalk.motionSteps', 'lorewalk.stepRingCelebratedDate', 'lorewalk_visited_pois',
  ]) {
    try { localStorage.removeItem(key) } catch { /* ignore */ }
  }
}

// True while the player has done nothing worth keeping. A sign-in on such a
// device takes the cloud save without a question.
export function isFreshProfile(profile: PlayerProfile): boolean {
  return profile.totalXp === 0
    && profile.visitHistory.length === 0
    && profile.hatchedCreatures.length === 0
    // The starter egg comes with every new profile, so it is not progress.
    && profile.eggs.every((e) => e.poiId === STARTER_EGG_ID)
}

// How many of this device's steps for a date the profile already holds. The
// step counter is per device, but profile.dailySteps syncs between devices,
// so the two numbers differ as soon as a second device walks on the same day.
const STEPS_APPLIED_KEY = 'lorewalk.stepsApplied'

export function loadAppliedSteps(dateKey: string): number | null {
  try {
    const stored = JSON.parse(localStorage.getItem(STEPS_APPLIED_KEY) ?? 'null') as { date: string; steps: number } | null
    return stored && stored.date === dateKey ? stored.steps : null
  } catch {
    return null
  }
}

export function saveAppliedSteps(dateKey: string, steps: number) {
  try {
    localStorage.setItem(STEPS_APPLIED_KEY, JSON.stringify({ date: dateKey, steps }))
  } catch {
    // ignore quota / private-mode failures
  }
}

// ─── Ticket economy ───────────────────────────────────────────────────────────

export const TICKET_COST_COINS = 200

// ─── Weekly party walk ────────────────────────────────────────────────────────

export const WEEKLY_WALK_PARTY_SIZE = 5
export const WEEKLY_WALK_TARGET_STEPS = 30_000
// How long mock members take to complete their share (drives their simulated pace)
const MOCK_MEMBER_DURATION_MS = import.meta.env.DEV ? 120_000 : 5 * 24 * 3_600_000

const MOCK_PARTY_POOL: Array<{ name: string; emoji: string }> = [
  { name: 'Aisha', emoji: '🌿' },
  { name: 'Rajan', emoji: '🐓' },
  { name: 'Wei Ling', emoji: '🧭' },
  { name: 'Priya', emoji: '🌸' },
]

// Returns the Monday 00:00 UTC of the week containing `now`.
export function weekStart(now = Date.now()): string {
  const d = new Date(now)
  const day = d.getUTCDay()  // 0=Sun, 1=Mon …
  const diffToMon = (day === 0 ? -6 : 1 - day)
  d.setUTCDate(d.getUTCDate() + diffToMon)
  d.setUTCHours(0, 0, 0, 0)
  return d.toISOString()
}

export function buildWeeklyWalk(startSteps: number): WeeklyPartyWalk {
  const targetPerMember = WEEKLY_WALK_TARGET_STEPS / WEEKLY_WALK_PARTY_SIZE
  const members: PartyMember[] = [
    // Pikmin-Bloom-style: the player isn't capped to an equal share - walking the
    // whole combined goal solo finishes the party walk, same as any real member.
    { id: 'player', name: 'You', emoji: '🧭', targetSteps: WEEKLY_WALK_TARGET_STEPS, isPlayer: true },
    ...MOCK_PARTY_POOL.slice(0, WEEKLY_WALK_PARTY_SIZE - 1).map((m) => ({
      id: `mock_${m.name}`,
      name: m.name,
      emoji: m.emoji,
      targetSteps: targetPerMember,
      isPlayer: false,
    })),
  ]
  return {
    id: `walk_${Date.now()}`,
    weekStart: weekStart(),
    totalTargetSteps: WEEKLY_WALK_TARGET_STEPS,
    partyMembers: members,
    joinedAt: new Date().toISOString(),
    startSteps,
    completedAt: null,
    rewardClaimed: false,
  }
}

// Steps contributed by a mock member based on time elapsed since join.
export function mockMemberProgressSteps(joinedAt: string, targetSteps: number, now = Date.now()): number {
  const elapsed = now - new Date(joinedAt).getTime()
  const fraction = Math.min(1, elapsed / MOCK_MEMBER_DURATION_MS)
  return Math.round(fraction * targetSteps)
}

// Player's contributed steps - capped at the combined party goal, not an equal
// share of it, so one person walking it all finishes the party walk alone.
// The walk lasts a week, so it adds up each day since the join. The count of
// one day starts at 0 at midnight, and a walk that measured from it lost the
// days before. startSteps holds the steps of the join day before the join.
export function playerProgressSteps(walk: WeeklyPartyWalk, dailySteps: Record<string, number>, now = Date.now()): number {
  const joinDay = localDateKey(new Date(walk.joinedAt))
  const today = localDateKey(new Date(now))
  let walked = 0
  for (const [day, steps] of Object.entries(dailySteps)) {
    if (day >= joinDay && day <= today) walked += steps
  }
  const gained = Math.max(0, walked - walk.startSteps)
  return Math.min(walk.totalTargetSteps, gained)
}

// Total combined steps across all party members.
export function partyTotalSteps(walk: WeeklyPartyWalk, dailySteps: Record<string, number>, now = Date.now()): number {
  return walk.partyMembers.reduce((sum, m) => {
    if (m.isPlayer) return sum + playerProgressSteps(walk, dailySteps, now)
    return sum + mockMemberProgressSteps(walk.joinedAt, m.targetSteps, now)
  }, 0)
}

// True once combined steps hit the target.
export function isWalkComplete(walk: WeeklyPartyWalk, dailySteps: Record<string, number>, now = Date.now()): boolean {
  return partyTotalSteps(walk, dailySteps, now) >= walk.totalTargetSteps
}

// Walk expires if the player is still on last week's walk.
export function isWalkExpired(walk: WeeklyPartyWalk, now = Date.now()): boolean {
  return walk.weekStart !== weekStart(now)
}

// dailySteps accumulates one entry per day for as long as the profile exists
// (never pruned), so summing it is an accurate lifetime total.
export function totalSteps(dailySteps: Record<string, number>): number {
  return Object.values(dailySteps).reduce((sum, steps) => sum + steps, 0)
}
