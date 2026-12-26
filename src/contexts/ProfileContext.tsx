import { nextGuideStep } from '@/lib/guide'
import { createContext, useContext, useState, useMemo, useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { Claim, CreatureLevelUp, DailyFind, Egg, StepToken, ExpeditionCollectResult, ExpeditionTarget, FoodCollectResult, FoodSpot, GuideState, HatchedCreature, NotificationPrefKey, PlaceInvite, PlayerAppearance, PlayerProfile, Poi, PremiumInterval, ShrineCollectResult, SquadExpedition } from '@/types'
import { useConnectionMode } from '@/contexts/ConnectionModeContext'
import { reportPartySteps } from '@/lib/walkParty'
import { supabase, ensureSession } from '@/lib/supabase'
import { useAccount, type Account } from '@/hooks/useAccount'
import { CloudSaveEngine, type CloudSaveState } from '@/lib/cloudSave'
import { fetchCoinGrants, applyCoinGrants } from '@/lib/coinGrants'
import { loadDeviceSteps } from '@/hooks/useStepCounter'
import { clearJournal } from '@/lib/journalDb'
import { getFoodDef } from '@/data/foods'
import { poiTier } from '@/lib/places'
import {
  loadProfile, saveProfile, isPoiLocked, loadAppliedSteps, saveAppliedSteps, localDateKey, clearLocalPlayerData,
  applyXp, updateStreak, checkAchievements, todayStr,
  streakChestMilestoneFor, rollStreakChestRewards, type StreakChestRewards,
  createEgg, createEggFor, eggChance, advanceEggs, hatchEgg, isEggReady,
  dailyFor, TRAIL_BONUS_COINS,
  affinityMultiplier, isAway, hasReturned, rollExpeditionPayout, claimPendingCoins,
  creatureCap, creatureSlotsCost, eggSlotCost, CREATURE_SLOT_CHUNK, MAX_EGG_SLOTS_CAP,
  STREAK_FREEZE_MAX, STREAK_FREEZE_COST,
  EXPEDITION_EGG_CHANCE, CREATURE_BASE_XP, applyCreatureXp, TIER_STEPS,
  rollEggTier,
  levelRewardsFor, applyLevelRewards, type LevelReward,
  spawnFoodNodes, onlySnacksInReach, makeFoodItem, collectReturnedFood,
  spawnShrineNodes, solveLoreResult, SHRINE_DURATION_MS, LORE_FOUND_MS, LORE_CREATURE_XP, creaturePower,
  TICKET_COST_COINS, buildWeeklyWalk, isWalkExpired, playerProgressSteps,
} from '@/lib/profile'
import { claimPassportGoal } from '@/lib/passport'
import {
  inviteRefusal, makeInvite, meetInvitesAt, claimInviteReward, isInviteOpen, sendInviteToServer, reportMeet, fetchInvites, mergeInvites,
  type InviteRefusal, type InviteReward, type SendResult,
} from '@/lib/invites'
import { SINGAPORE_POIS } from '@/data/singapore-pois'
import { addMonths, currentMonthKey, openGoalMonths, withStepGoalMonths, tokenState } from '@/lib/stepTokens'
import type { DaySteps } from '@/lib/health'

// Where a trip sets out: the place of the player at that moment.
export interface TripOrigin { lat: number; lon: number }
function originFields(from?: TripOrigin) {
  return from ? { fromLat: from.lat, fromLon: from.lon } : {}
}

export type DeleteResult = 'deleted' | 'failed' | 'unreachable'

interface ProfileContextValue {
  profile: PlayerProfile
  visitedPois: Set<string>
  addVisit: (poi: Poi) => CheckInResult | null
  applyTodaySteps: (dateKey: string, stepsToday: number, pastDays?: DaySteps[]) => void
  setDisplayName: (name: string) => void
  updateAppearance: (patch: Partial<PlayerAppearance>) => void
  hatchReadyEgg: (eggId: string, made?: HatchedCreature) => HatchedCreature | null
  renameCreature: (creatureId: string, nickname: string) => void
  justReady: Egg[]
  clearJustReady: () => void
  pendingLevelUp: { level: number; rewards: LevelReward[] } | null
  dismissLevelUp: () => void
  assignToSlot: (squadId: string, slotIndex: number, creatureId: string) => void
  clearSlot: (squadId: string, slotIndex: number) => void
  setActiveSquad: (squadId: string) => void
  renameSquad: (squadId: string, name: string) => void
  syncFoodNodes: (spots: FoodSpot[], focus: { lat: number; lon: number } | null) => void
  collectFind: (find: DailyFind) => boolean
  startExpedition: (squadId: string, target: ExpeditionTarget, durationMs: number, from?: TripOrigin) => void
  startFoodExpedition: (nodeId: string, creatureIds: string[], durationMs: number, from?: TripOrigin) => void
  collectFoodNode: (nodeId: string) => FoodCollectResult | null
  collectReturnedFoodNodes: () => FoodCollectResult[]
  busyCreatureIds: Set<string>
  collectExpedition: (squadId: string) => ExpeditionCollectResult | null
  recallSquad: (squadId: string) => void
  collectClaim: (poiId: string) => number
  releaseCreature: (creatureId: string) => void
  buyCreatureSlots: () => boolean
  buyEggSlot: () => boolean
  buyStreakFreeze: () => boolean
  addCoins: (amount: number) => void
  feedCreature: (creatureId: string, foodItemId: string) => void
  addXp: (amount: number) => void
  addDevEgg: (isShiny?: boolean) => void
  addDevStreakDays: (n: number) => void
  openStreakChest: () => StreakChestRewards | null
  toggleDevPremium: () => void
  toggleNotificationPref: (key: NotificationPrefKey) => void
  markNewsRead: (publishedAt: string) => void
  subscribePremium: (interval: 'monthly' | 'yearly') => void
  cancelPremium: () => void
  claimStepToken: (goalMonth: string) => Promise<StepToken | null>
  addDevGoalMonths: (n: number) => void
  claimPassport: (category: string) => number | null
  sendInvite: (to: { id: string; name: string }, poi: Poi) => Promise<SendResult | InviteRefusal>
  meetInvites: (poiId: string) => InviteReward[] | null
  claimInvite: (inviteId: string) => InviteReward | null
  devSeedInvite: () => void
  devMeetInvite: (inviteId: string) => void
  syncShrineNodes: (pois: Poi[], focus: { lat: number; lon: number }) => void
  closeGuideCard: () => void
  closeFeedTip: () => void
  startShrineExpedition: (nodeId: string, creatureIds: string[], from?: TripOrigin) => void
  collectShrineNode: (nodeId: string) => ShrineCollectResult | null
  buyTicket: () => boolean
  joinWeeklyWalk: (partyId?: string | null) => boolean
  claimWeeklyWalkReward: () => { coins: number; egg: boolean; loneBadge: string | null } | null
  // The player id for the friend features online, or null while they cannot run.
  socialUserId: string | null
  expireWeeklyWalkIfStale: () => void
  account: Account | null
  cloudSave: CloudSaveState
  resolveCloudConflict: (keep: 'device' | 'cloud') => Promise<void>
  setCloudConflictOpen: (open: boolean) => void
  signOut: () => Promise<void>
  deleteAccount: (opts?: { deviceOnly?: boolean }) => Promise<DeleteResult>
  // Reads the server-verified coin packs and adds the new ones. Resolves to
  // the number of coins that arrived.
  syncCoinGrants: () => Promise<number>
  coinsDelivered: number
  clearCoinsDelivered: () => void
}

export interface CheckInResult {
  xp: number
  egg: boolean
  trailCoins: number   // the bonus for the last stop of the trail of the week, or 0
  invites: InviteReward[]   // the "Meet me there" invites that this check-in met
}

const ProfileContext = createContext<ProfileContextValue | null>(null)

// Profile objects that came from a change the player did not make: the map
// spawning nodes, the account id, the server entitlement. The cloud save does
// not count them as unsaved progress. See CloudSaveEngine.profileChanged.
const housekeeping = new WeakSet<PlayerProfile>()

// Profile objects that a state updater made and that wait for a save. React
// can run an updater after a direct save, and a save inside the updater could
// then write an older copy over it. The profile saves once React commits it.
const saveOnCommit = new WeakSet<PlayerProfile>()

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<PlayerProfile>(loadProfile)
  const [justReady, setJustReady] = useState<Egg[]>([])
  const [pendingLevelUp, setPendingLevelUp] = useState<{ level: number; rewards: LevelReward[] } | null>(null)
  const { mode } = useConnectionMode()

  const account = useAccount(mode === 'online')
  const accountId = account?.userId ?? null

  // Online, the player id is the signed-in auth uid: every RLS policy and the
  // RevenueCat app user id key on it. A Google sign-in on a second device
  // swaps the uid, so this follows the account, not only the first sign-in.
  useEffect(() => {
    if (!accountId || profile.id === accountId) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the account lives in Supabase auth, outside React, and the profile must follow it
    setProfile((prev) => {
      const updated = { ...prev, id: accountId }
      housekeeping.add(updated)
      saveProfile(updated)
      return updated
    })
  }, [accountId, profile.id])

  // Cloud save. Only a linked (Google) account syncs: an anonymous session
  // dies with the device, so a save for it protects nothing.
  const [cloudEngine] = useState(() => new CloudSaveEngine(profile))
  const cloudSave = useSyncExternalStore(cloudEngine.subscribe, cloudEngine.getState)
  const cloudUserId = account && !account.isAnonymous ? account.userId : null

  useEffect(() => {
    cloudEngine.onAdopt = (cloudProfile) => {
      setProfile(cloudProfile)
      saveProfile(cloudProfile)
      // The cloud total for today can hold steps from another device. Pin
      // what this device already counted, so only its new steps add to it.
      const today = localDateKey(new Date())
      if (loadAppliedSteps(today) === null) saveAppliedSteps(today, loadDeviceSteps(today))
      setJustReady([])
      setPendingLevelUp(null)
    }
  }, [cloudEngine])

  useEffect(() => { cloudEngine.profileChanged(profile, housekeeping.has(profile)) }, [cloudEngine, profile])

  // A layout effect runs inside the commit, so no tap can save between them.
  useLayoutEffect(() => {
    if (!saveOnCommit.has(profile)) return
    saveOnCommit.delete(profile)
    saveProfile(profile)
  }, [profile])

  // The first steps guide moves on when the player did what its step asks.
  // The step follows from the profile, so it marks a housekeeping change.
  useEffect(() => {
    if (nextGuideStep(profile) === profile.guide.step) return
    updateGuide((guide, prev) => {
      const step = nextGuideStep(prev)
      return step === guide.step ? guide : { ...guide, step, at: new Date().toISOString() }
    })
  }, [profile])

  // Changes the guide on the latest profile, and saves it after the commit.
  function updateGuide(change: (guide: GuideState, prev: PlayerProfile) => GuideState) {
    setProfile((prev) => {
      const guide = change(prev.guide, prev)
      if (guide === prev.guide) return prev
      const next = { ...prev, guide }
      housekeeping.add(next)
      saveOnCommit.add(next)
      return next
    })
  }

  function closeGuideCard() {
    updateGuide((guide) => (guide.seen === guide.step ? guide : { ...guide, seen: guide.step }))
  }

  function closeFeedTip() {
    updateGuide((guide) => (guide.fed ? guide : { ...guide, fed: true }))
  }

  useEffect(() => {
    cloudEngine.setUser(cloudUserId)
    if (!cloudUserId) return
    // Coming back to the app is when another device may have played. Leaving
    // it is the last sure moment to upload.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void cloudEngine.sync()
      else void cloudEngine.flush()
    }
    const onOnline = () => void cloudEngine.sync()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onOnline)
    }
  }, [cloudEngine, cloudUserId])

  const resolveCloudConflict = useCallback(
    (keep: 'device' | 'cloud') => cloudEngine.resolveConflict(keep),
    [cloudEngine],
  )

  const setCloudConflictOpen = useCallback(
    (open: boolean) => cloudEngine.setConflictOpen(open),
    [cloudEngine],
  )

  // The profile stays on this device after a sign-out, so nothing is lost if
  // the last upload failed. scope 'local' keeps the other devices signed in.
  const signOut = useCallback(async () => {
    await cloudEngine.flush()
    await supabase.auth.signOut({ scope: 'local' })
  }, [cloudEngine])

  // Not reversible. The server removes every row of the player and the auth
  // user itself (the delete_account RPC). Only after that succeeds does the
  // device wipe its own copy and restart as a new guest. Nothing changes when
  // the server call fails.
  // Offline mode keeps no live account, but the stored session still works. A
  // guest_ profile never reached the server, so only the device copy goes.
  // A server profile without its session cannot reach its rows: the result is
  // 'unreachable', and the player can choose deviceOnly to start over.
  const deleteAccount = useCallback(async (opts?: { deviceOnly?: boolean }): Promise<DeleteResult> => {
    // An upload that lands after the delete would fail, but stop it anyway.
    cloudEngine.setUser(null)
    if (!opts?.deviceOnly) {
      const { data: { session } } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }))
      const ownSession = !!session && session.user.id === profile.id
      if (!ownSession && !profile.id.startsWith('guest_')) {
        cloudEngine.setUser(cloudUserId)
        return 'unreachable'
      }
      const { error } = ownSession ? await supabase.rpc('delete_account') : { error: null }
      if (error) {
        console.warn('delete_account failed', error.message)
        cloudEngine.setUser(cloudUserId)
        return 'failed'
      }
    }
    clearLocalPlayerData()
    await clearJournal().catch(() => { /* the album may not exist yet */ })
    await supabase.auth.signOut({ scope: 'local' }).catch(() => { /* the session is dead either way */ })
    window.location.reload()
    return 'deleted'
  }, [cloudEngine, cloudUserId, profile.id])

  // Server-verified entitlement sync. premium_entitlements is written only by
  // the revenuecat-webhook Edge Function after a real Google Play purchase -
  // once online, it overrides whatever the local isPremium flag says, per
  // CLAUDE.md's "must move to a server-verified entitlement" note. Offline
  // mode keeps trusting the local flag, for the dev cheats / test-purchase flow.
  useEffect(() => {
    // Wait until profile.id holds the account id (the effect above).
    if (mode !== 'online' || !accountId || profile.id !== accountId) return
    let cancelled = false
    async function checkEntitlement() {
      try {
        const { data, error } = await supabase
          .from('premium_entitlements')
          .select('is_active, interval, expires_at')
          .eq('player_id', accountId)
          .maybeSingle()
        if (cancelled) return
        // A query failure (e.g. the premium_entitlements migration hasn't been
        // applied to this Supabase project yet) is not the same as a real "not
        // active" answer - leave the local flag alone rather than revoke on it.
        if (error) { console.warn('premium_entitlements check failed', error.message); return }
        // is_active holds what was true at the last webhook event, so a missed
        // expiration event leaves it stale. expires_at decides.
        const isActive = !!data?.is_active && !!data.expires_at && new Date(data.expires_at).getTime() > Date.now()
        const interval = isActive ? ((data?.interval as PremiumInterval | null) ?? null) : null
        setProfile((prev) => {
          if (prev.isPremium === isActive && prev.premiumInterval === interval) return prev
          const updated = withStepGoalMonths({ ...prev, isPremium: isActive, premiumInterval: interval })
          housekeeping.add(updated)
          saveProfile(updated)
          return updated
        })
      } catch (err) {
        if (!cancelled) console.warn('premium_entitlements check failed', err)
      }
    }
    checkEntitlement()
    return () => { cancelled = true }
  }, [mode, accountId, profile.id])

  // Coin packs. The server records each verified purchase as a coin_grants
  // row, and this adds the rows that the profile has not counted yet. It waits
  // for the cloud save: a second device must first take the save that already
  // holds the grant, or it would add the grant itself and raise a conflict.
  const coinGrantsUserId =
    mode === 'online' && accountId && profile.id === accountId
    && (!cloudUserId || (cloudSave.status === 'synced' && !cloudSave.conflict))
      ? accountId
      : null
  const profileRef = useRef(profile)
  useEffect(() => { profileRef.current = profile }, [profile])
  const coinGrantSync = useRef<Promise<number> | null>(null)
  const [coinsDelivered, setCoinsDelivered] = useState(0)
  const clearCoinsDelivered = useCallback(() => setCoinsDelivered(0), [])

  const syncCoinGrants = useCallback((): Promise<number> => {
    if (!coinGrantsUserId) return Promise.resolve(0)
    if (coinGrantSync.current) return coinGrantSync.current
    const run = (async () => {
      const grants = await fetchCoinGrants(coinGrantsUserId)
      if (!grants) return 0
      const applied = applyCoinGrants(profileRef.current, grants)
      if (applied.coins === 0) return 0
      // Ahead of the render, so a call that follows at once counts nothing twice.
      profileRef.current = applied.profile
      setProfile((prev) => {
        const next = applyCoinGrants(prev, grants)
        if (next.coins === 0) return prev
        saveProfile(next.profile)
        return next.profile
      })
      setCoinsDelivered((n) => n + applied.coins)
      return applied.coins
    })().finally(() => { coinGrantSync.current = null })
    coinGrantSync.current = run
    return run
  }, [coinGrantsUserId])

  useEffect(() => {
    if (!coinGrantsUserId) return
    void syncCoinGrants()
    const onVisibility = () => { if (document.visibilityState === 'visible') void syncCoinGrants() }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [coinGrantsUserId, syncCoinGrants])

  // "Meet me there". The server carries the invites between friends: this
  // adds the invites that friends sent, tells the server about a meeting, and
  // marks an invite that the friend met. A friend can meet an invite while
  // this app is open, so it also reads every 2 minutes.
  const invitesUserId = coinGrantsUserId
  const inviteSync = useRef<Promise<void> | null>(null)
  const syncInvites = useCallback((): Promise<void> => {
    if (!invitesUserId) return Promise.resolve()
    if (inviteSync.current) return inviteSync.current
    const run = (async () => {
      const reported = new Set<string>()
      for (const inv of profileRef.current.invitesIn) {
        if (inv.metAt && !inv.metReported && await reportMeet(inv.id)) reported.add(inv.id)
      }
      const rows = await fetchInvites(invitesUserId)
      if (!rows) return
      setProfile((prev) => {
        const next = mergeInvites(prev, rows, reported)
        if (next === prev) return prev
        housekeeping.add(next)
        saveOnCommit.add(next)
        return next
      })
    })().finally(() => { inviteSync.current = null })
    inviteSync.current = run
    return run
  }, [invitesUserId])
  const syncInvitesRef = useRef(syncInvites)
  useEffect(() => { syncInvitesRef.current = syncInvites }, [syncInvites])
  // After a meeting: the sync reads profileRef, which follows the next commit.
  const laterSyncInvites = () => { setTimeout(() => void syncInvitesRef.current(), 1_000) }

  useEffect(() => {
    if (!invitesUserId) return
    void syncInvites()
    const onVisibility = () => { if (document.visibilityState === 'visible') void syncInvites() }
    document.addEventListener('visibilitychange', onVisibility)
    const id = setInterval(() => { if (document.visibilityState === 'visible') void syncInvites() }, 120_000)
    return () => { document.removeEventListener('visibilitychange', onVisibility); clearInterval(id) }
  }, [invitesUserId, syncInvites])

  // Party walk. Each member reports their own steps since the join, and every
  // member reads the rows of the party. A report goes at most one time each
  // minute, and when the app goes to the background.
  const partyWalk = profile.weeklyWalk
  const partyId = invitesUserId && partyWalk?.partyId && !partyWalk.rewardClaimed && !isWalkExpired(partyWalk) ? partyWalk.partyId : null
  const partySteps = partyWalk && partyId ? playerProgressSteps(partyWalk, profile.dailySteps) : 0
  const partyReport = useRef({ partyId: '', steps: -1, at: 0 })
  useEffect(() => {
    if (!partyId) return
    const report = (force: boolean) => {
      const last = partyReport.current
      if (last.partyId === partyId && last.steps === partySteps) return
      if (!force && last.partyId === partyId && Date.now() - last.at < 60_000) return
      partyReport.current = { partyId, steps: partySteps, at: Date.now() }
      void reportPartySteps(partyId, partySteps).then((ok) => { if (!ok) partyReport.current.steps = -1 })
    }
    report(false)
    const id = setInterval(() => report(false), 60_000)
    const onVisibility = () => { if (document.visibilityState === 'hidden') report(true) }
    document.addEventListener('visibilitychange', onVisibility)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVisibility) }
  }, [partyId, partySteps])

  const visitedPois = useMemo(
    () => new Set(profile.visitHistory.map((v) => v.poiId)),
    [profile.visitHistory],
  )

  // Creatures currently away and unavailable for new food expeditions: those already
  // dispatched to a food node, plus members of any squad out on a POI expedition.
  const busyCreatureIds = useMemo(() => {
    const ids = new Set<string>()
    for (const n of profile.foodNodes) {
      if (n.expedition) n.expedition.creatureIds.forEach((id) => ids.add(id))
    }
    for (const s of profile.squads) {
      if (s.expedition) s.slots.forEach((id) => id && ids.add(id))
    }
    return ids
  }, [profile.foodNodes, profile.squads])

  function addVisit(poi: Poi): CheckInResult | null {
    if (visitedPois.has(poi.id)) return null
    if (isPoiLocked(poi, profile)) return null

    const category = poi.category ?? 'landmark'
    // A trail stop goes away after its week, so it is not a station for a squad.
    const tier = poi.trail ? 'marker' : poiTier(poi)
    const creaturesById = new Map(profile.hatchedCreatures.map((c) => [c.id, c]))
    const activeSquad = profile.squads.find((s) => s.id === profile.activeSquadId)
    // A squad that's away on an expedition can't also boost live check-ins.
    const boostingSquad = activeSquad && !isAway(activeSquad) ? activeSquad : undefined
    const mult = affinityMultiplier(boostingSquad, category, creaturesById)
    const xpGained = Math.round((poi.points ?? 5) * mult)
    const { level, xp } = applyXp(profile.level, profile.xp, xpGained)
    const { streakDays, lastVisitDate, freezesUsed } = updateStreak(profile.lastVisitDate, profile.streakDays, profile.streakFreezes)
    const newMilestone = streakChestMilestoneFor(streakDays)
    const gotStreakChest = newMilestone > profile.streakChestMilestone

    const newHistory = [
      {
        poiId: poi.id,
        poiName: poi.name,
        poiCategory: category,
        visitedAt: new Date().toISOString(),
        xpEarned: xpGained,
        lat: poi.lat,
        lon: poi.lon,
        ...(tier !== 'landmark' && { tier }),
      },
      ...profile.visitHistory,
    ]

    const updatedAchievements = checkAchievements(
      profile.achievements,
      newHistory,
      level,
      streakDays,
      profile.dailySteps,
    )

    // Award a new egg from this POI if a slot is available
    const gotEgg = profile.eggs.length < profile.maxEggSlots && Math.random() < eggChance(poi)
    const updatedEggs = gotEgg ? [...profile.eggs, createEgg(poi)] : profile.eggs

    const trail = poi.trail
    const finishedTrail = !!trail && profile.trailBonusWeek !== trail.week &&
      trail.stopIds.every((id) => id === poi.id || visitedPois.has(id))
    const trailCoins = finishedTrail ? TRAIL_BONUS_COINS : 0

    const updated: PlayerProfile = {
      ...profile,
      level,
      xp,
      totalXp: profile.totalXp + xpGained,
      visitHistory: newHistory,
      achievements: updatedAchievements,
      lastVisitDate,
      streakDays,
      streakFreezes: profile.streakFreezes - freezesUsed,
      pendingStreakChest: profile.pendingStreakChest || gotStreakChest,
      streakChestMilestone: gotStreakChest ? newMilestone : profile.streakChestMilestone,
      eggs: updatedEggs,
      coins: profile.coins + trailCoins,
      trailBonusWeek: finishedTrail ? trail.week : profile.trailBonusWeek,
    }

    // A friend's invite to this place is met in the same save.
    const met = meetInvitesAt(updated, poi.id, Date.now())
    const final = withLevelUpRewards(profile, met?.profile ?? updated)
    setProfile(final)
    saveProfile(final)
    if (met) laterSyncInvites()
    return { xp: xpGained, egg: gotEgg, trailCoins, invites: met?.rewards ?? [] }
  }

  function setDisplayName(name: string) {
    const updated = { ...profile, displayName: name.trim() || 'Explorer' }
    setProfile(updated)
    saveProfile(updated)
  }

  function updateAppearance(patch: Partial<PlayerAppearance>) {
    persist({ ...profile, appearance: { ...profile.appearance, ...patch } })
  }

  // Rolls + applies a perfect-week streak chest's contents. Returns null if none
  // is pending (e.g. a stale tap after it was already opened elsewhere).
  function openStreakChest(): StreakChestRewards | null {
    if (!profile.pendingStreakChest) return null
    const rewards = rollStreakChestRewards()
    const { level, xp } = applyXp(profile.level, profile.xp, rewards.xp)
    const eggs = rewards.egg && profile.eggs.length < profile.maxEggSlots
      ? [...profile.eggs, createEggFor('streak_chest', 'Streak Chest', 'landmark')]
      : profile.eggs
    const foodInventory = rewards.food
      ? [...profile.foodInventory, makeFoodItem(rewards.food.id)]
      : profile.foodInventory

    const built: PlayerProfile = {
      ...profile,
      pendingStreakChest: false,
      coins: profile.coins + rewards.coins,
      level, xp, totalXp: profile.totalXp + rewards.xp,
      eggs, foodInventory,
    }
    persist(withLevelUpRewards(profile, built))
    return rewards
  }

  // Dev cheat: advances the streak by a full chest interval (7 days) through the
  // real updateStreak/milestone path, so it also exercises the achievement check.
  function addDevStreakDays(n: number) {
    const streakDays = profile.streakDays + n
    const newMilestone = streakChestMilestoneFor(streakDays)
    const gotStreakChest = newMilestone > profile.streakChestMilestone
    const achievements = checkAchievements(profile.achievements, profile.visitHistory, profile.level, streakDays, profile.dailySteps)
    persist({
      ...profile,
      streakDays,
      lastVisitDate: todayStr(),
      achievements,
      pendingStreakChest: profile.pendingStreakChest || gotStreakChest,
      streakChestMilestone: gotStreakChest ? newMilestone : profile.streakChestMilestone,
    })
  }

  // Apply today's step count, which only climbs within a day. The delta
  // advances the eggs, and the same write logs the day in dailySteps for the
  // journal and the Monthly Step Goal. One write on purpose: two writes from the same snapshot would drop the first.
  // A ready egg waits for the player to tap it in the Creatures tab.
  function applyTodaySteps(dateKey: string, stepsToday: number, pastDays: DaySteps[] = []) {
    // stepsToday counts this device only, but dailySteps can hold steps that
    // another device walked today. So the delta comes from what this device
    // already applied, and the day's total grows by it.
    const dayTotal = profile.dailySteps[dateKey] ?? 0
    const applied = loadAppliedSteps(dateKey) ?? Math.min(dayTotal, stepsToday)
    const delta = Math.max(0, stepsToday - applied)

    // A past day comes from Health Connect, which counted while the app was
    // closed. The day takes the higher number, and the eggs get the difference.
    const dailySteps = { ...profile.dailySteps, [dateKey]: dayTotal + delta }
    let gained = delta
    for (const day of pastDays) {
      const have = dailySteps[day.date] ?? 0
      if (day.date === dateKey || day.steps <= have) continue
      gained += day.steps - have
      dailySteps[day.date] = day.steps
    }
    if (gained <= 0) return

    const eggs = advanceEggs(profile.eggs, gained)
    const newlyReady = eggs.filter((egg, i) => isEggReady(egg) && !isEggReady(profile.eggs[i]))
    const achievements = checkAchievements(profile.achievements, profile.visitHistory, profile.level, profile.streakDays, dailySteps)
    persist(withStepGoalMonths({ ...profile, eggs, dailySteps, achievements }))
    if (delta > 0) saveAppliedSteps(dateKey, stepsToday)
    if (newlyReady.length > 0) setJustReady(newlyReady)
  }

  // Stable identity: consumers list this in effect deps (MapPage's ready toast),
  // so recreating it each render would reset their timers on any profile change.
  const clearJustReady = useCallback(() => {
    setJustReady([])
  }, [])

  // Hatch a single ready egg, triggered by the player tapping it in the Creatures tab.
  // `made` is a creature that the hatch screen drew in advance, so the save keeps the one it showed.
  function hatchReadyEgg(eggId: string, made?: HatchedCreature): HatchedCreature | null {
    const egg = profile.eggs.find((e) => e.id === eggId)
    if (!egg || !isEggReady(egg)) return null
    const cap = creatureCap(profile.level, profile.bonusCreatureSlots)
    if (profile.hatchedCreatures.length >= cap) return null

    const creature = made ?? hatchEgg(egg)
    const updated: PlayerProfile = {
      ...profile,
      eggs: profile.eggs.filter((e) => e.id !== eggId),
      hatchedCreatures: [...profile.hatchedCreatures, creature],
    }
    setProfile(updated)
    saveProfile(updated)
    return creature
  }

  function renameCreature(creatureId: string, nickname: string) {
    const trimmed = nickname.trim()
    const updated: PlayerProfile = {
      ...profile,
      hatchedCreatures: profile.hatchedCreatures.map((c) =>
        c.id === creatureId ? { ...c, nickname: trimmed || undefined } : c,
      ),
    }
    setProfile(updated)
    saveProfile(updated)
  }

  function persist(updated: PlayerProfile) {
    setProfile(updated)
    saveProfile(updated)
  }

  // If the player crossed a level boundary, collect rewards for every new level,
  // apply them to the profile, and queue the level-up screen.
  function withLevelUpRewards(before: PlayerProfile, after: PlayerProfile): PlayerProfile {
    if (after.level <= before.level) return after
    const allRewards: LevelReward[] = []
    for (let lvl = before.level + 1; lvl <= after.level; lvl++) {
      allRewards.push(...levelRewardsFor(lvl))
    }
    const rewardUpdates = applyLevelRewards(after, allRewards)
    setPendingLevelUp({ level: after.level, rewards: allRewards })
    return { ...after, ...rewardUpdates }
  }

  // Assign a creature to a slot, removing it from any slot it already occupies
  // (a creature can be in at most one slot across all squads).
  function assignToSlot(squadId: string, slotIndex: number, creatureId: string) {
    const squads = profile.squads.map((sq) => {
      const slots = sq.slots.map((id) => (id === creatureId ? null : id))
      if (sq.id === squadId) slots[slotIndex] = creatureId
      return { ...sq, slots }
    })
    persist({ ...profile, squads })
  }

  function clearSlot(squadId: string, slotIndex: number) {
    const squads = profile.squads.map((sq) =>
      sq.id === squadId
        ? { ...sq, slots: sq.slots.map((id, i) => (i === slotIndex ? null : id)) }
        : sq,
    )
    persist({ ...profile, squads })
  }

  function setActiveSquad(squadId: string) {
    persist({ ...profile, activeSquadId: squadId })
  }

  function renameSquad(squadId: string, name: string) {
    const trimmed = name.trim()
    const squads = profile.squads.map((sq) =>
      sq.id === squadId ? { ...sq, name: trimmed || sq.name } : sq,
    )
    persist({ ...profile, squads })
  }

  // Builds on the newest profile, not on the snapshot of this render. The sync
  // runs while the player walks, so it can meet a coin grant or a check-in, and
  // a save from an old snapshot loses what they added.
  function syncFoodNodes(spots: FoodSpot[], focus: { lat: number; lon: number } | null) {
    const today = todayStr()
    setProfile((prev) => {
      const needSnack = onlySnacksInReach(prev.hatchedCreatures)
      const updated = spawnFoodNodes(spots, prev.foodNodes, focus, today, dailyFor(prev, today).foodSpots, needSnack)
      const changed =
        updated.length !== prev.foodNodes.length ||
        updated.some((n, i) => n !== prev.foodNodes[i])
      if (!changed) return prev
      const next = { ...prev, foodNodes: updated }
      housekeeping.add(next)
      saveProfile(next)
      return next
    })
  }

  // Dispatch a set of creatures (not a squad) to a food node, Pikmin-style.
  function startFoodExpedition(nodeId: string, creatureIds: string[], durationMs: number, from?: TripOrigin) {
    if (creatureIds.length === 0) return
    const node = profile.foodNodes.find((n) => n.id === nodeId)
    if (!node || node.expedition) return
    const now = Date.now()
    const foodNodes = profile.foodNodes.map((n) =>
      n.id === nodeId
        ? {
            ...n,
            expedition: {
              creatureIds,
              startedAt: new Date(now).toISOString(),
              returnsAt: new Date(now + durationMs).toISOString(),
              ...originFields(from),
            },
          }
        : n,
    )
    persist({ ...profile, foodNodes })
  }

  // Collect a returned food expedition: award the food, grant the dispatched
  // creatures XP, and remove the node from the map.
  function collectFoodNode(nodeId: string): FoodCollectResult | null {
    return collectFood(new Set([nodeId]))[0] ?? null
  }

  // Collect every food expedition that is home. The creatures bring the food
  // back by themselves, so the player needs no tap. Builds on the newest
  // profile, like the food sync, so it cannot save an old snapshot over a
  // check-in in the same moment.
  function collectReturnedFoodNodes(): FoodCollectResult[] {
    return collectFood()
  }

  function collectFood(onlyIds?: ReadonlySet<string>): FoodCollectResult[] {
    const now = Date.now()
    const { results } = collectReturnedFood(profile, now, onlyIds)
    if (results.length === 0) return []
    setProfile((prev) => {
      const next = collectReturnedFood(prev, now, onlyIds)
      if (next.results.length === 0) return prev
      saveProfile(next.profile)
      return next.profile
    })
    return results
  }

  // Pick up a daily find. Returns false when the player already has it.
  function collectFind(find: DailyFind): boolean {
    const today = dailyFor(profile, todayStr())
    if (today.finds.includes(find.id)) return false
    persist({
      ...profile,
      coins: profile.coins + find.coins,
      foodInventory: find.foodId ? [...profile.foodInventory, makeFoodItem(find.foodId)] : profile.foodInventory,
      daily: { ...today, finds: [...today.finds, find.id] },
    })
    return true
  }

  function startExpedition(squadId: string, target: ExpeditionTarget, durationMs: number, from?: TripOrigin) {
    const squad = profile.squads.find((sq) => sq.id === squadId)
    if (!squad || !squad.slots.some(Boolean)) return
    const now = Date.now()
    const expedition: SquadExpedition = {
      ...target,
      startedAt: new Date(now).toISOString(),
      returnsAt: new Date(now + durationMs).toISOString(),
      ...originFields(from),
    }
    const squads = profile.squads.map((sq) =>
      sq.id === squadId ? { ...sq, expedition } : sq,
    )
    persist({ ...profile, squads })
  }

  // Collect a returned squad expedition: award XP/coins/egg and claim the landmark.
  function collectExpedition(squadId: string): ExpeditionCollectResult | null {
    const squad = profile.squads.find((s) => s.id === squadId)
    if (!squad?.expedition || !hasReturned(squad.expedition, Date.now())) return null

    const exp = squad.expedition
    const creaturesById = new Map(profile.hatchedCreatures.map((c) => [c.id, c]))
    const mult = affinityMultiplier(squad, exp.poiCategory, creaturesById)
    const { xp, coins } = rollExpeditionPayout(squad, creaturesById)
    const { level, xp: newXp } = applyXp(profile.level, profile.xp, xp)

    const creatureXp = Math.round(CREATURE_BASE_XP * mult)
    const squadMemberIds = new Set(squad.slots.filter(Boolean) as string[])
    const levelUps: CreatureLevelUp[] = []
    const hatchedCreatures = profile.hatchedCreatures.map((c) => {
      if (!squadMemberIds.has(c.id)) return c
      const updated = applyCreatureXp(c, creatureXp)
      if (updated.level > c.level) levelUps.push({ creatureId: c.id, species: c.species, fromLevel: c.level, newLevel: updated.level })
      return updated
    })

    const squads = profile.squads.map((sq) => sq.id === squadId ? { ...sq, expedition: null } : sq)

    // Egg chance + claim landmark.
    const slotFree = profile.eggs.length < profile.maxEggSlots
    const gotEgg = slotFree && Math.random() < EXPEDITION_EGG_CHANCE
    const eggs = gotEgg ? [...profile.eggs, createEggFor(exp.poiId, exp.poiName, exp.poiCategory)] : profile.eggs
    const nowIso = new Date().toISOString()
    const newClaim: Claim = {
      poiId: exp.poiId, poiName: exp.poiName, poiCategory: exp.poiCategory,
      lat: exp.lat, lon: exp.lon, affinity: mult, claimedAt: nowIso, lastCollectedAt: nowIso,
    }
    const claims = [...profile.claims.filter((c) => c.poiId !== exp.poiId), newClaim]
    const built: PlayerProfile = {
      ...profile, squads, eggs, claims, hatchedCreatures,
      level, xp: newXp, totalXp: profile.totalXp + xp, coins: profile.coins + coins,
    }
    persist(withLevelUpRewards(profile, built))
    return { xp, coins, egg: gotEgg, food: null, levelUps }
  }

  // Collect coins a held landmark has accrued since its last collection.
  function collectClaim(poiId: string): number {
    const claim = profile.claims.find((c) => c.poiId === poiId)
    if (!claim) return 0
    const coins = claimPendingCoins(claim, Date.now())
    if (coins <= 0) return 0
    const claims = profile.claims.map((c) =>
      c.poiId === poiId ? { ...c, lastCollectedAt: new Date().toISOString() } : c,
    )
    persist({ ...profile, claims, coins: profile.coins + coins })
    return coins
  }

  // Release a creature (frees a storage slot); also pull it from any squad slot.
  function releaseCreature(creatureId: string) {
    const hatchedCreatures = profile.hatchedCreatures.filter((c) => c.id !== creatureId)
    const squads = profile.squads.map((sq) => ({
      ...sq,
      slots: sq.slots.map((id) => (id === creatureId ? null : id)),
    }))
    persist({ ...profile, hatchedCreatures, squads })
  }

  // ── Shop ──────────────────────────────────────────────────────────────────
  function buyCreatureSlots(): boolean {
    const cost = creatureSlotsCost(profile.bonusCreatureSlots)
    if (profile.coins < cost) return false
    persist({
      ...profile,
      coins: profile.coins - cost,
      bonusCreatureSlots: profile.bonusCreatureSlots + CREATURE_SLOT_CHUNK,
    })
    return true
  }

  function buyEggSlot(): boolean {
    if (profile.maxEggSlots >= MAX_EGG_SLOTS_CAP) return false
    const cost = eggSlotCost(profile.maxEggSlots)
    if (profile.coins < cost) return false
    persist({ ...profile, coins: profile.coins - cost, maxEggSlots: profile.maxEggSlots + 1 })
    return true
  }

  function buyStreakFreeze(): boolean {
    if (profile.streakFreezes >= STREAK_FREEZE_MAX) return false
    if (profile.coins < STREAK_FREEZE_COST) return false
    persist({ ...profile, coins: profile.coins - STREAK_FREEZE_COST, streakFreezes: profile.streakFreezes + 1 })
    return true
  }

  // Credit purchased coins. NOTE: coin packs aren't wired to real payment yet
  // (see src/lib/billing.ts, currently only used for Premium subscriptions);
  // this just applies the granted amount from ShopPage's simulated purchase.
  function addCoins(amount: number) {
    persist({ ...profile, coins: profile.coins + amount })
  }

  function feedCreature(creatureId: string, foodItemId: string) {
    const item = profile.foodInventory.find((f) => f.id === foodItemId)
    if (!item) return
    const def = getFoodDef(item.foodId)
    if (!def) return
    const hatchedCreatures = profile.hatchedCreatures.map((c) =>
      c.id === creatureId ? applyCreatureXp(c, def.xp) : c,
    )
    const foodInventory = profile.foodInventory.filter((f) => f.id !== foodItemId)
    const FEED_PLAYER_XP = 5
    const { level, xp } = applyXp(profile.level, profile.xp, FEED_PLAYER_XP)
    const before = profile
    const built: PlayerProfile = {
      ...profile, hatchedCreatures, foodInventory,
      level, xp, totalXp: profile.totalXp + FEED_PLAYER_XP,
      guide: profile.guide.fed ? profile.guide : { ...profile.guide, fed: true },
    }
    persist(withLevelUpRewards(before, built))
  }

  function recallSquad(squadId: string) {
    const squads = profile.squads.map((sq) =>
      sq.id === squadId ? { ...sq, expedition: null } : sq,
    )
    persist({ ...profile, squads })
  }

  const dismissLevelUp = useCallback(() => setPendingLevelUp(null), [])

  function addXp(amount: number) {
    const { level, xp } = applyXp(profile.level, profile.xp, amount)
    const updated = { ...profile, level, xp, totalXp: profile.totalXp + amount }
    persist(withLevelUpRewards(profile, updated))
  }

  function addDevEgg(isShiny = false) {
    if (profile.eggs.length >= profile.maxEggSlots) return
    const categories = ['heritage', 'landmark', 'arts', 'religious', 'nature', 'food']
    const category = categories[Math.floor(Math.random() * categories.length)]
    const tier = rollEggTier(category)
    const egg: Egg = {
      id: `egg_dev_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      poiId: 'dev',
      poiName: 'Dev Cheat',
      poiCategory: category,
      tier,
      stepsRequired: TIER_STEPS[tier],
      stepsProgress: TIER_STEPS[tier],  // immediately ready
      acquiredAt: new Date().toISOString(),
      isShiny,
    }
    persist({ ...profile, eggs: [...profile.eggs, egg] })
  }

  function toggleDevPremium() {
    const isPremium = !profile.isPremium
    persist(withStepGoalMonths({ ...profile, isPremium, premiumInterval: isPremium ? 'monthly' : null }))
  }

  function toggleNotificationPref(key: NotificationPrefKey) {
    persist({ ...profile, [key]: !profile[key] })
  }

  // Only ever moves forward, so an older post arriving late cannot re-mark
  // newer ones unread.
  function markNewsRead(publishedAt: string) {
    if (profile.lastReadNewsAt && profile.lastReadNewsAt >= publishedAt) return
    persist({ ...profile, lastReadNewsAt: publishedAt })
  }

  function subscribePremium(interval: 'monthly' | 'yearly') {
    if (profile.isPremium) return
    persist(withStepGoalMonths({ ...profile, isPremium: true, premiumInterval: interval }))
  }

  // Only revokes eligibility going forward - the goal months and the tokens stay in
  // the profile, same as parkrun keeps past results after a runner stops.
  function cancelPremium() {
    if (!profile.isPremium) return
    persist({ ...profile, isPremium: false, premiumInterval: null })
  }

  // The server keeps its own list of goal months, because it cannot see steps
  // but it can see the calendar and the entitlement. record_step_goal adds an
  // open month for a player with Premium. A player who fakes steps therefore
  // still needs as many paid months as a player who walks.
  const recordedGoalMonths = useRef(new Set<string>())
  const recordStepGoalMonths = useCallback(async (months: string[]) => {
    const open = openGoalMonths().filter((m) => months.includes(m) && !recordedGoalMonths.current.has(m))
    if (open.length === 0 || !(await ensureSession())) return
    for (const month of open) {
      const { error } = await supabase.rpc('record_step_goal', { p_month_key: month })
      if (error) console.warn('record_step_goal failed', error.message)
      else recordedGoalMonths.current.add(month)
    }
  }, [])

  useEffect(() => {
    if (mode !== 'online' || !profile.isPremium) return
    void recordStepGoalMonths(profile.stepGoalMonths)
  }, [mode, profile.isPremium, profile.stepGoalMonths, recordStepGoalMonths])

  // A Step Token is a physical item, so the server issues the claim. The
  // claim_monthly_token RPC checks the goal months that the server recorded and
  // the pickup window of 3 months. Only a dev build may claim offline.
  async function claimStepToken(goalMonth: string): Promise<StepToken | null> {
    if (!profile.stepGoalMonths.includes(goalMonth) || tokenState(goalMonth, profile.stepTokens) !== 'ready') return null

    let token: StepToken
    if (import.meta.env.DEV && mode !== 'online') {
      token = { monthKey: goalMonth, claimedAt: new Date().toISOString() }
    } else {
      if (mode !== 'online' || !(await ensureSession())) return null
      await recordStepGoalMonths(profile.stepGoalMonths)
      const { data, error } = await supabase.rpc('claim_monthly_token', { p_month_key: goalMonth })
      const row = (data as { month_key: string; claim_code: string; claimed_at: string }[] | null)?.[0]
      if (error || !row) {
        if (error) console.warn('claim_monthly_token failed', error.message)
        return null
      }
      token = { monthKey: row.month_key, claimedAt: row.claimed_at, claimCode: row.claim_code }
    }
    setProfile((prev) => {
      if (prev.stepTokens.some((t) => t.monthKey === token.monthKey)) return prev
      const updated = { ...prev, stepTokens: [...prev.stepTokens, token] }
      saveProfile(updated)
      return updated
    })
    return token
  }

  // Dev cheat: the months before this one, newest first, become goal months.
  function addDevGoalMonths(n: number) {
    const months: string[] = []
    for (let back = 1; months.length < n && back < 120; back++) {
      const m = addMonths(currentMonthKey(), -back)
      if (!profile.stepGoalMonths.includes(m)) months.push(m)
    }
    persist({ ...profile, stepGoalMonths: [...profile.stepGoalMonths, ...months] })
  }

  function claimPassport(category: string): number | null {
    const result = claimPassportGoal(profile, category)
    if (!result) return null
    persist(result.profile)
    return result.coins
  }

  // Offline, the invite stays on this device: the friends are test friends.
  async function sendInvite(to: { id: string; name: string }, poi: Poi): Promise<SendResult | InviteRefusal> {
    const now = Date.now()
    const refusal = inviteRefusal(profileRef.current, to.id, poi.id, now)
    if (refusal) return refusal
    const invite = makeInvite(profileRef.current, to, { id: poi.id, name: poi.name, category: poi.category ?? 'landmark', lat: poi.lat, lon: poi.lon }, now)
    if (mode === 'online') {
      const result = await sendInviteToServer(invite)
      if (result !== 'sent') return result
    }
    setProfile((prev) => {
      const next = { ...prev, invitesOut: [...prev.invitesOut, invite] }
      saveOnCommit.add(next)
      return next
    })
    return 'sent'
  }

  // The player is at a place that they already visited.
  function meetInvites(poiId: string): InviteReward[] | null {
    const met = meetInvitesAt(profile, poiId, Date.now())
    if (!met) return null
    persist(met.profile)
    laterSyncInvites()
    return met.rewards
  }

  function claimInvite(inviteId: string): InviteReward | null {
    const result = claimInviteReward(profile, inviteId, Date.now())
    if (!result) return null
    persist(result.profile)
    return result.reward
  }

  // Dev only: a test friend asks the player to the nearest landmark that the
  // player has not visited, or to any landmark.
  function devSeedInvite() {
    const poi = SINGAPORE_POIS.find((p) => !visitedPois.has(p.id) && !profile.invitesIn.some((i) => i.poiId === p.id && isInviteOpen(i, Date.now()))) ?? SINGAPORE_POIS[0]
    const invite: PlaceInvite = {
      ...makeInvite(profile, { id: profile.id, name: profile.displayName }, { id: poi.id, name: poi.name, category: poi.category ?? 'landmark', lat: poi.lat, lon: poi.lon }, Date.now()),
      fromPlayerId: 'stub-1',
      fromName: 'Aria Tanaka',
    }
    persist({ ...profile, invitesIn: [...profile.invitesIn, invite] })
  }

  // Dev only: the friend of an invite that this player sent met it.
  function devMeetInvite(inviteId: string) {
    persist({
      ...profile,
      invitesOut: profile.invitesOut.map((i) => (i.id === inviteId && !i.metAt ? { ...i, metAt: new Date().toISOString() } : i)),
    })
  }

  function syncShrineNodes(pois: Poi[], focus: { lat: number; lon: number }) {
    // Build on the latest profile. A copy from the last render can miss a
    // change of the same moment, such as food that a trip brought home.
    setProfile((prev) => {
      const owned = new Set(prev.loreCards.map((c) => c.poiId))
      const updated = spawnShrineNodes(pois, prev.shrineNodes, owned, focus)
      const changed =
        updated.length !== prev.shrineNodes.length ||
        updated.some((n, i) => n.id !== prev.shrineNodes[i]?.id)
      if (!changed) return prev
      const next = { ...prev, shrineNodes: updated }
      housekeeping.add(next)
      saveOnCommit.add(next)
      return next
    })
  }

  function startShrineExpedition(nodeId: string, creatureIds: string[], from?: TripOrigin) {
    const node = profile.shrineNodes.find((n) => n.id === nodeId)
    if (!node || node.expedition || node.clearedUntil) return
    const power = creatureIds.reduce((sum, id) => {
      const c = profile.hatchedCreatures.find((x) => x.id === id)
      return sum + (c ? creaturePower(c) : 0)
    }, 0)
    // A search cannot fail, so a team without the power does not set out.
    if (power < node.difficulty) return
    const now = Date.now()
    const expedition = {
      creatureIds,
      power,
      startedAt: new Date(now).toISOString(),
      returnsAt: new Date(now + SHRINE_DURATION_MS).toISOString(),
      ...originFields(from),
    }
    const shrineNodes = profile.shrineNodes.map((n) =>
      n.id === nodeId ? { ...n, expedition } : n,
    )
    persist({ ...profile, shrineNodes })
  }

  function collectShrineNode(nodeId: string): ShrineCollectResult | null {
    const node = profile.shrineNodes.find((n) => n.id === nodeId)
    const exp = node?.expedition
    if (!exp || Date.now() < new Date(exp.returnsAt).getTime()) return null
    const participants = exp.creatureIds
      .map((id) => profile.hatchedCreatures.find((c) => c.id === id))
      .filter((c): c is NonNullable<typeof c> => !!c)
    // A search from an older build can be short of power. It pays all the same.
    const result = solveLoreResult(participants)
    const { level, xp: newXp } = applyXp(profile.level, profile.xp, result.xp)
    const hatchedCreatures = profile.hatchedCreatures.map((c) => {
      if (!exp.creatureIds.includes(c.id)) return c
      return applyCreatureXp(c, LORE_CREATURE_XP)
    })
    // The egg uses the egg slots like every other reward.
    const egg = result.egg && profile.eggs.length < profile.maxEggSlots
    const eggs = egg
      ? [...profile.eggs, createEggFor(node!.poiId, node!.poiName, node!.poiCategory)]
      : profile.eggs
    const clearedUntil = new Date(Date.now() + LORE_FOUND_MS).toISOString()
    const shrineNodes = profile.shrineNodes.map((n) =>
      n.id === nodeId ? { ...n, expedition: null, clearedUntil } : n,
    )
    const newCard = !profile.loreCards.some((c) => c.poiId === node!.poiId)
    const loreCards = newCard
      ? [...profile.loreCards, { poiId: node!.poiId, poiName: node!.poiName, poiCategory: node!.poiCategory, foundAt: new Date().toISOString() }]
      : profile.loreCards
    const built: PlayerProfile = {
      ...profile, shrineNodes, loreCards, hatchedCreatures, eggs,
      level, xp: newXp, totalXp: profile.totalXp + result.xp,
      coins: profile.coins + result.coins,
    }
    persist(withLevelUpRewards(profile, built))
    return { ...result, egg, newCard }
  }

  // ─── Ticket economy ────────────────────────────────────────────────────────

  function buyTicket(): boolean {
    if (profile.coins < TICKET_COST_COINS) return false
    persist({ ...profile, coins: profile.coins - TICKET_COST_COINS, tickets: profile.tickets + 1 })
    return true
  }

  // ─── Weekly Walk ───────────────────────────────────────────────────────────

  // A party walk passes the id of the party that the server made or joined.
  function joinWeeklyWalk(partyId: string | null = null): boolean {
    if (profile.tickets < 1) return false
    const walk = buildWeeklyWalk(profile.dailySteps[localDateKey(new Date())] ?? 0, partyId)
    persist({ ...profile, tickets: profile.tickets - 1, weeklyWalk: walk })
    return true
  }

  // The panel checks the goal first: a party walk adds up the steps of every
  // member, and only the server knows them. A solo walk earns the Lone badge
  // of the month, one time for each month.
  function claimWeeklyWalkReward(): { coins: number; egg: boolean; loneBadge: string | null } | null {
    const walk = profile.weeklyWalk
    if (!walk || walk.rewardClaimed) return null
    const coins = Math.round(80 + Math.random() * 40)
    const egg = true
    const { level, xp: newXp } = applyXp(profile.level, profile.xp, 75)
    const eggs = [...profile.eggs, { ...createEggFor('weekly_walk', 'Weekly Walk', 'landmark'), tier: 'rare' as const, stepsRequired: TIER_STEPS.rare }]
    const month = localDateKey(new Date()).slice(0, 7)
    const loneBadge = !walk.partyId && !profile.loneBadges.includes(month) ? month : null
    const built: PlayerProfile = {
      ...profile,
      weeklyWalk: { ...walk, completedAt: walk.completedAt ?? new Date().toISOString(), rewardClaimed: true },
      loneBadges: loneBadge ? [...profile.loneBadges, loneBadge] : profile.loneBadges,
      coins: profile.coins + coins,
      eggs, level, xp: newXp, totalXp: profile.totalXp + 75,
    }
    persist(withLevelUpRewards(profile, built))
    return { coins, egg, loneBadge }
  }

  function expireWeeklyWalkIfStale() {
    if (profile.weeklyWalk && isWalkExpired(profile.weeklyWalk)) {
      persist({ ...profile, weeklyWalk: null })
    }
  }

  return (
    <ProfileContext.Provider value={{
      profile, visitedPois, addVisit, applyTodaySteps, setDisplayName, updateAppearance, hatchReadyEgg, renameCreature, justReady, clearJustReady,
      pendingLevelUp, dismissLevelUp,
      assignToSlot, clearSlot, setActiveSquad, renameSquad,
      syncFoodNodes, collectFind, startExpedition, startFoodExpedition, collectFoodNode, collectReturnedFoodNodes, busyCreatureIds, collectExpedition, recallSquad, collectClaim,
      releaseCreature, buyCreatureSlots, buyEggSlot, buyStreakFreeze, addCoins, feedCreature, addXp, addDevEgg, addDevStreakDays, openStreakChest, claimStepToken, addDevGoalMonths, toggleDevPremium, toggleNotificationPref, markNewsRead, subscribePremium, cancelPremium, 
      syncShrineNodes, startShrineExpedition, collectShrineNode, closeGuideCard, closeFeedTip,
      buyTicket, joinWeeklyWalk, claimWeeklyWalkReward, expireWeeklyWalkIfStale, socialUserId: invitesUserId,
      account, cloudSave, resolveCloudConflict, setCloudConflictOpen, signOut, deleteAccount,
      syncCoinGrants, coinsDelivered, clearCoinsDelivered,
      claimPassport, sendInvite, meetInvites, claimInvite, devSeedInvite, devMeetInvite,
    }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('useProfile must be used within ProfileProvider')
  return ctx
}
