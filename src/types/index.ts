export type PoiCategory = 'permanent' | 'temporary'

// How much a place gives. A landmark is a curated place with the full reward.
// A marker is a small heritage site, such as a plaque or a heritage tree. A
// spot is a local place, such as a park. A POI without a tier is a landmark.
export type PoiTier = 'landmark' | 'marker' | 'spot'

// A stop on the trail of the week. See lib/places.ts.
export interface PoiTrail {
  week: string
  area: string
  stopIds: string[]
}

export interface Poi {
  id: string
  name: string
  description: string
  lat: number
  lon: number
  kind: PoiCategory
  points?: number
  category?: string
  learnMoreUrl?: string
  premiumOnly?: boolean
  activeUntil?: string
  creatureRewardId?: string | null
  tier?: PoiTier
  source?: string   // who published the place, for the credit in the panel
  area?: string     // planning area, such as "Tiong Bahru"
  trail?: PoiTrail
}

// A hawker centre or a kopitiam. Food nodes show at these.
export interface FoodSpot {
  id: string
  name: string
  lat: number
  lon: number
}

export type FindKind = 'day' | 'night' | 'rain'

// A small pickup at a public spot. The set changes each day, and it is the
// same for every player. See dailyFinds() in lib/places.ts.
export interface DailyFind {
  id: string
  kind: FindKind
  lat: number
  lon: number
  coins: number
  foodId: string | null
}

// What the player already took today. `date` is the Singapore day.
export interface DailyState {
  date: string
  finds: string[]       // DailyFind ids
  foodSpots: string[]   // FoodSpot ids whose food node the player collected
}


export interface PlanterSlot {
  id: string
  creature_species: string
  points_invested: number
  points_required: number
  started_at: string
}

export interface Expedition {
  id: string
  creature_id: string
  started_at: string
  returns_at: string
  status: 'active' | 'returned'
}

export type EggTier = 'common' | 'uncommon' | 'rare' | 'epic'

export interface Egg {
  id: string
  poiId: string
  poiName: string
  poiCategory: string
  tier: EggTier
  stepsRequired: number
  stepsProgress: number
  acquiredAt: string
  isShiny?: boolean
}

export interface HatchedCreature {
  id: string
  species: string
  nickname?: string
  emoji: string
  creatureType?: string
  isShiny?: boolean
  poiOriginId: string
  poiOriginName: string
  poiCategory: string
  hatchedAt: string
  level: number
  xp: number
}

export interface PlayerPosition {
  latitude: number
  longitude: number
  accuracy: number
  timestamp: number
  // Metres per second from the device, or null when it gives none.
  speed?: number | null
}

export interface VisitRecord {
  poiId: string
  poiName: string
  poiCategory: string
  visitedAt: string       // ISO date string
  xpEarned: number
  lat?: number            // snapshot so visited POIs can be used as squad stations
  lon?: number
  tier?: PoiTier          // absent on a landmark and on a save from before tiers
}

export interface SquadExpedition {
  poiId: string
  poiName: string
  poiCategory: string
  lat: number
  lon: number
  startedAt: string   // ISO
  returnsAt: string   // ISO
  // Where the squad set out. The map walks the creatures from here to the place.
  fromLat?: number
  fromLon?: number
}

export interface Squad {
  id: string
  name: string
  slots: (string | null)[]   // hatched-creature ids; length === SQUAD_SLOTS
  expedition: SquadExpedition | null
}

// Target a squad can be sent to - drawn from a visited POI.
export interface ExpeditionTarget {
  poiId: string
  poiName: string
  poiCategory: string
  lat: number
  lon: number
}

export interface Achievement {
  id: string
  name: string
  description: string
  icon: string
  unlockedAt: string | null  // ISO date, null if locked
}

export type PremiumInterval = 'monthly' | 'yearly'

export type NewsCategory = 'update' | 'event' | 'community'

// Title and body are keyed by locale code. Only 'en' is guaranteed: news copy
// is authored after ship, so a post can carry fewer locales than the UI does.
// Read them through newsText(), which falls back to English.
export interface NewsPost {
  id: string
  publishedAt: string   // ISO
  category: NewsCategory
  heroUrl: string | null
  title: Record<string, string>
  body: Record<string, string>
}

// The first steps guide: a new player meets one part of the game at a time.
// `step` is the part that is open now. `seen` is the last step whose card the
// player closed, and `at` is when the step began. `fed` turns true when the
// player closed the feed tip or fed a creature.
export type GuideStep = 'egg' | 'food' | 'places' | 'lore' | 'shop' | 'done'
export interface GuideState {
  step: GuideStep
  seen: GuideStep | null
  at: string
  fed: boolean
}

export interface PlayerProfile {
  id: string
  displayName: string
  level: number
  xp: number              // XP within current level (resets on level up)
  totalXp: number         // cumulative, never resets
  visitHistory: VisitRecord[]
  achievements: Achievement[]
  createdAt: string
  lastVisitDate: string | null  // ISO date of last check-in (for streak)
  streakDays: number
  pendingStreakChest: boolean    // a perfect-week chest is waiting to be tapped open
  streakChestMilestone: number   // highest streak-day count (multiple of STREAK_CHEST_INTERVAL) already granted
  streakFreezes: number   // held streak-freeze items (shop), capped at STREAK_FREEZE_MAX; auto-consumed to cover a missed day
  eggs: Egg[]
  hatchedCreatures: HatchedCreature[]
  foodInventory: FoodItem[]
  foodNodes: FoodNode[]
  shrineNodes: ShrineNode[]   // the Lost Lore searches. The name stays for older saves.
  loreCards: LoreCard[]
  guide: GuideState      // the first steps guide for a new player. See src/lib/guide.ts.
  maxEggSlots: number
  bonusCreatureSlots: number   // extra creature storage bought in the shop
  squads: Squad[]
  activeSquadId: string | null
  coins: number
  coinGrantsApplied: string[]   // ids of the server-verified coin packs already added to coins, see lib/coinGrants.ts
  tickets: number
  claims: Claim[]
  passportClaims: Record<string, number>   // category -> how many goals of its passport page paid out, see lib/passport.ts
  invitesIn: PlaceInvite[]    // "Meet me there": friends asked this player to a place, see lib/invites.ts
  invitesOut: PlaceInvite[]   // invites that this player sent
  weeklyWalk: WeeklyPartyWalk | null
  loneBadges: string[]   // months (YYYY-MM) with a finished solo Weekly Walk, see data/loneBadges.ts
  dailySteps: Record<string, number>   // local date (YYYY-MM-DD) -> steps that day
  isPremium: boolean   // client-side only for now; not server-verified, see lib/profile.ts
  premiumInterval: PremiumInterval | null   // billing cycle while isPremium; null when not subscribed
  dailyMotivationNotifications: boolean   // the daily nudge at 18:00, see lib/notifications.ts
  partyWalkNotifications: boolean         // preference only; no push delivery wired up yet
  challengesNotifications: boolean        // preference only; no push delivery wired up yet
  friendsAndGiftsNotifications: boolean   // preference only; no push delivery wired up yet
  latestNewsNotifications: boolean        // preference only; no push delivery wired up yet
  tripNotifications: boolean              // a notice when creatures come home from a trip, see lib/notifications.ts
  lastReadNewsAt: string | null   // publishedAt of the newest post already seen; null = nothing read
  appearance: PlayerAppearance
  daily: DailyState
  trailBonusWeek: string | null   // the week whose trail bonus the player already got
  stepGoalMonths: string[]   // each 'YYYY-MM' in which the player walked the Monthly Step Goal with Premium, see lib/stepTokens.ts
  stepTokens: StepToken[]    // a pickup code for each goal month that the player claimed
}

// The physical token of one goal month. claimStepToken() in ProfileContext is
// the only write. The pickup code is the claim: staff scan it at the Community Walk.
export interface StepToken {
  monthKey: string     // 'YYYY-MM' of the goal month: its design and its pickup window
  claimedAt: string
  claimCode?: string   // pickup code from the claim_monthly_token RPC; absent on a dev offline claim
}

export interface PlayerAppearance {
  bodyId: string       // an AVATAR_BODIES id in data/cosmetics.ts
  skinToneId: string
  hairColorId: string
  eyeColorId: string
  topId: string
  bottomId: string
  shoesId: string
  headItemId: string   // 'none' is a valid id, always present in the catalog
  glassesId: string    // 'noGlasses' is a valid id, always present in the catalog
  itemColors?: Record<string, string>   // item id -> an ITEM_COLORS id; an item without an entry keeps its own colour
}

export type NotificationPrefKey =
  | 'dailyMotivationNotifications'
  | 'partyWalkNotifications'
  | 'challengesNotifications'
  | 'friendsAndGiftsNotifications'
  | 'latestNewsNotifications'
  | 'tripNotifications'

// "Meet me there": a player asks a friend to a place that the player visited.
// When the friend comes within 50 m before expiresAt, both get a reward.
// lib/invites.ts holds the rules, and the place_invites table carries it online.
export interface PlaceInvite {
  id: string            // a uuid, the same on both devices and on the server
  fromPlayerId: string
  fromName: string
  toPlayerId: string
  toName: string
  poiId: string
  poiName: string
  poiCategory: string
  lat: number
  lon: number
  sentAt: string
  expiresAt: string
  metAt: string | null
  rewardedAt: string | null   // when this player took the reward
  metReported?: boolean       // the receiver told the server about the meeting
}

export interface FoodItem {
  id: string       // unique inventory instance
  foodId: string   // references FoodDef.id
  acquiredAt: string
}

export interface ExpeditionCollectResult {
  xp: number
  coins: number
  egg: boolean
  food: { id: string; name: string; emoji: string } | null
  levelUps: CreatureLevelUp[]
}

// Creatures dispatched to a food node (Pikmin-style ad-hoc selection, not a squad).
export interface FoodExpedition {
  creatureIds: string[]
  startedAt: string   // ISO
  returnsAt: string   // ISO
  fromLat?: number    // where the creatures set out, see SquadExpedition
  fromLon?: number
}

// A food item that has appeared on the map near a POI. Send creatures to retrieve
// it; the node is removed from the map once the expedition is collected.
export interface FoodNode {
  id: string
  foodId: string
  lat: number
  lon: number
  poiId: string
  poiName: string
  poiCategory: string
  spawnedAt: string
  expedition?: FoodExpedition | null
}

export interface FoodCollectResult {
  food: { id: string; name: string; emoji: string }
  levelUps: CreatureLevelUp[]
}

export interface ShrineExpedition {
  creatureIds: string[]
  power: number       // total power sent
  startedAt: string
  returnsAt: string
  fromLat?: number    // where the creatures set out, see SquadExpedition
  fromLon?: number
}

export interface ShrineNode {
  id: string
  poiId: string
  poiName: string
  poiCategory: string
  lat: number
  lon: number
  difficulty: number   // power required to win
  spawnedAt: string
  expedition?: ShrineExpedition | null
  clearedUntil?: string | null  // ISO. The lore is found, and the node stays until this time
}

// A story that creatures found at a landmark. The text is the landmark's description.
export interface LoreCard {
  poiId: string
  poiName: string
  poiCategory: string
  foundAt: string
}

export interface ShrineCollectResult {
  newCard: boolean
  coins: number
  egg: boolean
  xp: number
  levelUps: CreatureLevelUp[]
}

// ─── Weekly walk ─────────────────────────────────────────────────────────────

export interface WeeklyPartyWalk {
  id: string
  weekStart: string         // ISO Monday midnight UTC
  totalTargetSteps: number
  joinedAt: string          // ISO when player joined
  startSteps: number        // the steps of the join day before the join (profile.dailySteps)
  partyId: string | null    // the party on the server, see lib/walkParty.ts; null for a solo walk
  completedAt: string | null
  rewardClaimed: boolean
}

// ─── Reward screen ────────────────────────────────────────────────────────────

export type RewardItemType = 'xp' | 'coins' | 'egg' | 'level_up' | 'badge' | 'food'

// A creature that levelled up while it was away. The reward screen shows its render.
export interface CreatureLevelUp {
  creatureId: string
  species: string
  fromLevel: number
  newLevel: number
}

export interface RewardItem {
  type: RewardItemType
  amount?: number
  label?: string            // for level_up: creature name; for badge/food: item name
  creatureId?: string       // for level_up: the creature, for its render and nickname
  fromLevel?: number        // for level_up: the level before
  emoji?: string            // overrides the type's default icon (e.g. the specific food)
  spriteId?: string         // key for the 3D icon, e.g. food_<id>. Defaults to the emoji
}

export interface RewardConfig {
  emoji: string
  spriteId?: string
  title: string
  subtitle?: string
  story?: string          // a short text under the subtitle, such as the story on a lore card
  items: RewardItem[]
  stepToken?: string      // a goal month: renders its token instead of the emoji header
  checkIns?: string[]     // a check-in: one line for each place, shown in place of the subtitle
}

// A landmark the player holds (claimed by finishing an expedition there). Held
// landmarks passively generate coins over time, scaled by the snapshot affinity.
export interface Claim {
  poiId: string
  poiName: string
  poiCategory: string
  lat: number
  lon: number
  affinity: number         // reward multiplier captured when claimed
  claimedAt: string        // ISO
  lastCollectedAt: string  // ISO
}
