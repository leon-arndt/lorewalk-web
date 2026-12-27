import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLocale } from '@/contexts/LocaleContext'
import { MapView, type MapViewState, type MarkerCreature } from '@/components/Map/MapView'
import type { CharacterSpec, TripSpec } from '@/lib/mapCharacters'
import { creatureSpriteKey } from '@/lib/creaturePreview'
import { PoiDetailPanel } from '@/components/UI/PoiDetailPanel'
import { FoodNodePanel } from '@/components/UI/FoodNodePanel'
import { LorePanel } from '@/components/UI/LorePanel'
import { LORE_STORIES } from '@/data/lore'
import { WeeklyWalkPanel } from '@/components/UI/WeeklyWalkPanel'
import { NextGoalCard } from '@/components/UI/NextGoalCard'
import { GuideCard, type GuideCardKind } from '@/components/UI/GuideCard'
import { GUIDE_LANDMARK_RADIUS_M, feedTipOpen, guideCardOpen, guideReached } from '@/lib/guide'
import { pickNextGoal } from '@/lib/nextGoal'
import { INVITE_MEET_RADIUS_M, isInviteOpen, type InviteReward } from '@/lib/invites'
import { JournalOverlay } from '@/components/UI/JournalOverlay'
import { NewsOverlay } from '@/components/UI/NewsOverlay'
import { useReward } from '@/contexts/RewardContext'
import { StepCounter } from '@/components/UI/StepCounter'
import { LevelCapsule } from '@/components/UI/LevelCapsule'
import { CoinCapsule } from '@/components/UI/CoinCapsule'
import { EmojiSprite } from '@/components/UI/EmojiSprite'
import { usePlayerLocation } from '@/contexts/PlayerLocationContext'
import { usePois } from '@/hooks/usePois'
import { useNews, unreadCount } from '@/hooks/useNews'
import { useProfile } from '@/contexts/ProfileContext'
import { useConnectionMode } from '@/contexts/ConnectionModeContext'
import { hudTag } from '@/lib/paper'
import { haversineDistance } from '@/lib/mapUtils'
import { dailyFor, isPoiLocked, isWeeklyWalkLocked, SQUAD_SLOTS, todayStr, WEEKLY_WALK_UNLOCK_LEVEL } from '@/lib/profile'
import { dailyFinds, FIND_PICKUP_RADIUS_M, poiTier, poisInView } from '@/lib/places'
import { getAmbience, onAmbienceChange } from '@/lib/ambience'
import { getFoodDef } from '@/data/foods'
import { creatureDefBySpecies } from '@/data/creatures'
import type { DailyFind, FindKind, FoodCollectResult, HatchedCreature, Poi, RewardItem } from '@/types'
import { accent, categoryColors, indigo, paperLight, stamp, inkHint } from '@/lib/theme'
import { motion } from 'motion/react'
import { popSpring } from '@/lib/motion'

const CHECKIN_RADIUS_M = 50

// The camera reports its middle in steps of about 330 m, and the player in steps
// of about 110 m, so the nearby pins, finds, and food do not change on each frame.
const VIEW_STEP_DEG = 0.003
const FOCUS_STEP_DEG = 0.001
// Lore follows the focus in steps of about 500 m, a tenth of its radius.
const LORE_FOCUS_STEP_DEG = 0.005
const LORE_SYNC_DELAY_MS = 400
// The coins and the eggs of the invites that one meeting paid out.
function inviteItems(rewards: InviteReward[]): RewardItem[] {
  const coins = rewards.reduce((n, r) => n + r.coins, 0)
  const eggs = rewards.filter((r) => r.egg).length
  return [
    ...(coins ? [{ type: 'coins' as const, amount: coins }] : []),
    ...Array.from({ length: eggs }, () => ({ type: 'egg' as const })),
  ]
}

function snap(value: number, step: number): number {
  return Math.round(value / step) * step
}

const FIND_EMOJI: Record<FindKind, string> = { day: '✨', night: '🌙', rain: '☔' }
const FIND_LABEL = { day: 'find_label_day', night: 'find_label_night', rain: 'find_label_rain' } as const

// The parts of the sky that change what the map offers, plus the Singapore day.
function readSky() {
  const a = getAmbience()
  return { night: a.night > 0.5, rain: a.rain > 0.15, day: todayStr() }
}

function categoryColor(category?: string): number {
  return (category && categoryColors[category]) || 0x94a3b8
}


// How a creature looks as a 3D character on the map.
function characterSpec(id: string, c?: HatchedCreature): CharacterSpec {
  const def = c && creatureDefBySpecies(c.species)
  return {
    id,
    color: def?.color ?? categoryColor(c?.poiCategory),
    category: c?.poiCategory,
    shiny: c?.isShiny,
    hat: def?.hat,
    body: def?.body,
    color2: def?.color2,
  }
}

interface TripTimes { startedAt: string; returnsAt: string; fromLat?: number; fromLon?: number }

function markerCreature(c?: HatchedCreature): MarkerCreature {
  return c ? { emoji: c.emoji, key: creatureSpriteKey(c.species, c.isShiny) } : { emoji: '🐾', key: '' }
}

export function MapPage() {
  const { t } = useLocale()
  const { position, gpsError, gpsLoading, steps, distanceM } = usePlayerLocation()
  const { pois, places } = usePois()
  const { posts: newsPosts } = useNews()
  const { profile, visitedPois, addVisit, syncFoodNodes, collectFind, startFoodExpedition, collectFoodNode, collectReturnedFoodNodes, syncShrineNodes, startShrineExpedition, collectShrineNode, closeGuideCard, closeFeedTip, meetInvites } = useProfile()
  const { showReward, showToast, pendingReward } = useReward()
  const { mode } = useConnectionMode()
  const navigate = useNavigate()
  // The map stays mounted under every tab so it shows through their frosted
  // pages. Its HUD and panels only show on the map tab itself.
  const onMapTab = useLocation().pathname === '/'
  const [selectedPoi, setSelectedPoi] = useState<Poi | null>(null)
  const [isPanelClosing, setIsPanelClosing] = useState(false)
  const panelCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [selectedFoodNodeId, setSelectedFoodNodeId] = useState<string | null>(null)
  const [isFoodPanelClosing, setIsFoodPanelClosing] = useState(false)
  const foodPanelCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [selectedShrineNodeId, setSelectedShrineNodeId] = useState<string | null>(null)
  const [isShrinePanelClosing, setIsShrinePanelClosing] = useState(false)
  const shrinePanelCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [weeklyWalkOpen, setWeeklyWalkOpen] = useState(false)
  const [isWeeklyWalkClosing, setIsWeeklyWalkClosing] = useState(false)
  const weeklyWalkCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [journalOpen, setJournalOpen] = useState(false)
  const [newsOpen, setNewsOpen] = useState(false)
  const [bearing, setBearing] = useState(0)
  const compassResetRef = useRef<(() => void) | null>(null)
  const recenterRef = useRef<(() => void) | null>(null)
  const focusRef = useRef<((lat: number, lon: number) => void) | null>(null)
  const [cameraAway, setCameraAway] = useState(false)
  const [view, setView] = useState<MapViewState | null>(null)
  const [sky, setSky] = useState(readSky)

  const handleViewChange = useCallback((v: MapViewState) => {
    const next = { lat: snap(v.lat, VIEW_STEP_DEG), lon: snap(v.lon, VIEW_STEP_DEG), zoom: Math.floor(v.zoom) }
    setView((prev) => (prev && prev.lat === next.lat && prev.lon === next.lon && prev.zoom === next.zoom ? prev : next))
  }, [])

  useEffect(() => {
    const update = () => {
      const next = readSky()
      setSky((prev) => (prev.night === next.night && prev.rain === next.rain && prev.day === next.day ? prev : next))
    }
    const off = onAmbienceChange(update)
    const tick = setInterval(update, 60_000)
    return () => { off(); clearInterval(tick) }
  }, [])

  // Where the nearby things gather: the player, or the middle of the map
  // without a GPS fix.
  const focusLat = position ? snap(position.latitude, FOCUS_STEP_DEG) : view?.lat ?? null
  const focusLon = position ? snap(position.longitude, FOCUS_STEP_DEG) : view?.lon ?? null
  const focus = useMemo(
    () => (focusLat !== null && focusLon !== null ? { lat: focusLat, lon: focusLon } : null),
    [focusLat, focusLon],
  )

  // Every creature that is away walks its trip on the map: to a food node, to
  // a shrine, or with its squad to a landmark, and back to the player.
  const trips = useMemo(() => {
    const byId = new Map(profile.hatchedCreatures.map((c) => [c.id, c]))
    const trip = (id: string, ids: string[], lat: number, lon: number, e: TripTimes): TripSpec => ({
      id,
      creatures: ids.map((cid) => characterSpec(cid, byId.get(cid))),
      from: e.fromLat != null && e.fromLon != null ? [e.fromLon, e.fromLat] : null,
      to: [lon, lat],
      startedAt: new Date(e.startedAt).getTime(),
      returnsAt: new Date(e.returnsAt).getTime(),
    })
    const list: TripSpec[] = []
    for (const n of profile.foodNodes) {
      if (n.expedition) list.push(trip(n.id, n.expedition.creatureIds, n.lat, n.lon, n.expedition))
    }
    for (const n of profile.shrineNodes) {
      if (n.expedition) list.push(trip(n.id, n.expedition.creatureIds, n.lat, n.lon, n.expedition))
    }
    for (const s of profile.squads) {
      const e = s.expedition
      if (e) list.push(trip(s.id, s.slots.filter((id): id is string => !!id), e.lat, e.lon, e))
    }
    return list
  }, [profile.foodNodes, profile.shrineNodes, profile.squads, profile.hatchedCreatures])

  // A marker compares a trip with this clock to show its gift badge. The clock
  // moves at each return time, so the markers take their ready state when a
  // trip is home. A render must not read Date.now() itself.
  const [tripClock, setTripClock] = useState(() => Date.now())
  useEffect(() => {
    const now = Date.now()
    const next = trips.map((t) => t.returnsAt).filter((ms) => ms > now).sort((a, b) => a - b)[0]
    if (next === undefined) return
    const timer = setTimeout(() => setTripClock(Date.now()), next - now + 50)
    return () => clearTimeout(timer)
  }, [trips, tripClock])

  // The active squad's creatures become the 3D companions that walk with you -
  // unless that squad is away on an expedition: it then walks its trip.
  // When the active squad is empty, show a few neutral "ambient" wanderers so the
  // map is never lifeless (they're replaced by real members once you assign any).
  const companions = useMemo(() => {
    // Always the player's own creatures: the active squad first. When it is away
    // or busy, the next squad that is home, then any creatures at home. Nobody
    // walks with you only when no creature is at home.
    const byId = new Map(profile.hatchedCreatures.map((c) => [c.id, c]))
    const onTrip = new Set(trips.flatMap((t) => t.creatures.map((c) => c.id)))
    const away = new Set(profile.squads.filter((s) => s.expedition).flatMap((s) => s.slots))
    const home = (id: string | null): id is string => !!id && byId.has(id) && !onTrip.has(id) && !away.has(id)
    const active = profile.squads.find((s) => s.id === profile.activeSquadId)
    const squads = active ? [active, ...profile.squads.filter((s) => s !== active)] : profile.squads
    const fromSquad = squads.map((s) => s.slots.filter(home)).find((ids) => ids.length > 0)
    const ids = fromSquad ?? [...profile.hatchedCreatures].reverse().map((c) => c.id).filter(home).slice(0, SQUAD_SLOTS)
    return ids.map((id) => characterSpec(id, byId.get(id)))
  }, [profile.squads, profile.activeSquadId, profile.hatchedCreatures, trips])

  // The first steps guide opens the map one part at a time. Check-in works
  // from the start, also at a place whose pin does not show yet.
  const foodOpen = guideReached(profile, 'food')
  const placesOpen = guideReached(profile, 'places')
  const loreOpen = guideReached(profile, 'lore')

  const foodNodeMarkers = useMemo(
    () => {
      if (!foodOpen) return []
      return profile.foodNodes.map((n) => {
        const def = getFoodDef(n.foodId)
        const state: 'idle' | 'busy' | 'ready' = !n.expedition
          ? 'idle'
          : tripClock >= new Date(n.expedition.returnsAt).getTime() ? 'ready' : 'busy'
        return { id: n.id, foodId: n.foodId, emoji: def?.emoji ?? '🍜', name: def?.name ?? 'Food', lat: n.lat, lon: n.lon, state }
      })
    },
    [profile.foodNodes, tripClock, foodOpen],
  )

  const selectedFoodNode = useMemo(
    () => profile.foodNodes.find((n) => n.id === selectedFoodNodeId) ?? null,
    [profile.foodNodes, selectedFoodNodeId],
  )

  const shrineNodeMarkers = useMemo(
    () => {
      if (!loreOpen) return []
      const now = tripClock
      // A found node leaves the map when its time is up. The next sync puts a new one elsewhere.
      return profile.shrineNodes.filter((n) => !n.clearedUntil || now < new Date(n.clearedUntil).getTime()).map((n) => {
        const state: 'idle' | 'busy' | 'ready' | 'cleared' =
          n.clearedUntil
            ? 'cleared'
            : !n.expedition
              ? 'idle'
              : now >= new Date(n.expedition.returnsAt).getTime() ? 'ready' : 'busy'
        return { id: n.id, name: n.poiName, lat: n.lat, lon: n.lon, state }
      })
    },
    [profile.shrineNodes, tripClock, loreOpen],
  )

  const selectedShrineNode = useMemo(
    () => profile.shrineNodes.find((n) => n.id === selectedShrineNodeId) ?? null,
    [profile.shrineNodes, selectedShrineNodeId],
  )

  // Lost Lore stands at landmarks only, not at a marker or a spot, and near the
  // player. It follows the focus on a coarse grid, so a walk does not move it
  // each step. The sync waits until the food sync of the same fix has saved:
  // each sync saves the full profile from its own snapshot.
  const landmarks = useMemo(() => pois.filter((p) => poiTier(p) === 'landmark' && p.kind === 'permanent'), [pois])
  const syncLoreRef = useRef(syncShrineNodes)
  useEffect(() => { syncLoreRef.current = syncShrineNodes })
  const loreLat = focus ? snap(focus.lat, LORE_FOCUS_STEP_DEG) : null
  const loreLon = focus ? snap(focus.lon, LORE_FOCUS_STEP_DEG) : null
  useEffect(() => {
    if (landmarks.length === 0 || loreLat == null || loreLon == null) return
    const timer = setTimeout(() => syncLoreRef.current(landmarks, { lat: loreLat, lon: loreLon }), LORE_SYNC_DELAY_MS)
    return () => clearTimeout(timer)
  }, [landmarks, loreLat, loreLon])

  // Food shows at the hawker centres and kopitiams near the focus, and the set
  // changes each day. The sync waits one task: a check-in in the same GPS fix
  // saves the profile first, and the sync must build on that save, not replace it.
  const syncFoodRef = useRef(syncFoodNodes)
  useEffect(() => { syncFoodRef.current = syncFoodNodes })
  const foodSpots = places?.foodSpots
  const foodDone = dailyFor(profile, sky.day).foodSpots.length
  useEffect(() => {
    if (!foodSpots || !focus) return
    const timer = setTimeout(() => syncFoodRef.current(foodSpots, focus), 0)
    return () => clearTimeout(timer)
  }, [foodSpots, focus, sky.day, foodDone])

  const finds = useMemo(
    () => (places && focus && placesOpen ? dailyFinds(places, focus, sky.day, sky, dailyFor(profile, sky.day).finds) : []),
    [places, focus, sky, profile.daily, placesOpen], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const findMarkers = useMemo(
    () => finds.map((f) => ({ id: f.id, emoji: FIND_EMOJI[f.kind], name: t(FIND_LABEL[f.kind]), lat: f.lat, lon: f.lon })),
    [finds, t],
  )

  const takeFind = useCallback((find: DailyFind) => {
    if (!collectFind(find)) return
    const food = find.foodId ? getFoodDef(find.foodId)?.name : undefined
    showToast(food
      ? t('find_toast_food', { food, coins: find.coins })
      : t('find_toast_coins', { coins: find.coins }))
  }, [collectFind, showToast, t])

  const claimMarkers = useMemo(
    () => profile.claims.map((c) => ({
      id: c.poiId, name: c.poiName, lat: c.lat, lon: c.lon,
      color: `#${categoryColor(c.poiCategory).toString(16).padStart(6, '0')}`,
    })),
    [profile.claims],
  )

  const squadMarkers = useMemo(() => {
    const byId = new Map(profile.hatchedCreatures.map((c) => [c.id, c]))
    const now = tripClock
    return profile.squads
      .filter((s) => s.expedition)
      .map((s) => ({
        id: s.id,
        name: s.name,
        creatures: s.slots
          .filter((id): id is string => !!id)
          .map((id) => markerCreature(byId.get(id))),
        lat: s.expedition!.lat,
        lon: s.expedition!.lon,
        isActive: profile.activeSquadId === s.id,
        ready: now >= new Date(s.expedition!.returnsAt).getTime(),
      }))
  }, [profile.squads, profile.hatchedCreatures, profile.activeSquadId, tripClock])

  // Tracks POIs already auto-checked-in this session to prevent double-firing
  // while position keeps updating inside the radius.
  const autoCheckedRef = useRef<Set<string>>(new Set())

  const checkIn = useCallback((poi: Poi) => {
    const result = addVisit(poi)
    if (!result) return
    const items: RewardItem[] = [{ type: 'xp', amount: result.xp }]
    if (result.egg) items.push({ type: 'egg' })
    if (result.trailCoins) items.push({ type: 'coins', amount: result.trailCoins })
    items.push(...inviteItems(result.invites))
    const met = result.invites[0]
    const line = met ? t('invite_reward_subtitle', { name: met.fromName, place: poi.name })
      : result.trailCoins && poi.trail ? t('trail_complete', { area: poi.trail.area }) : poi.name
    showReward({ emoji: '📍', title: t('checkin_reward_title'), checkIns: [line], items })
  }, [addVisit, showReward, t])

  // A friend asked the player to a place that the player visited before.
  const meetAt = useCallback((poiId: string): boolean => {
    const rewards = meetInvites(poiId)
    if (!rewards) return false
    showReward({
      emoji: '📍',
      title: t('invites_title'),
      subtitle: t('invite_reward_subtitle', { name: rewards[0].fromName, place: rewards[0].poiName }),
      items: inviteItems(rewards),
    })
    return true
  }, [meetInvites, showReward, t])

  // Online: auto check-in whenever position enters 50 m of an unvisited POI. It runs again
  // after each visit, so all the places in range share one reward screen.
  useEffect(() => {
    if (mode !== 'online' || !position) return
    for (const poi of pois) {
      if (visitedPois.has(poi.id) || autoCheckedRef.current.has(poi.id)) continue
      const d = haversineDistance(position.latitude, position.longitude, poi.lat, poi.lon)
      if (d <= CHECKIN_RADIUS_M) {
        autoCheckedRef.current.add(poi.id)
        if (isPoiLocked(poi, profile)) {
          showToast(t('toast_poi_premium_locked', { name: poi.name }))
          continue
        }
        // One per fix: a second addVisit from the same profile snapshot would
        // overwrite the first. The visit runs this effect again for any other POI in range.
        checkIn(poi)
        return
      }
    }
    // A meeting at a place that the player already visited. A check-in meets
    // the invites at its own place.
    const now = Date.now()
    const invite = profile.invitesIn.find((i) => isInviteOpen(i, now)
      && haversineDistance(position.latitude, position.longitude, i.lat, i.lon) <= INVITE_MEET_RADIUS_M)
    if (invite && meetAt(invite.poiId)) return
    // A find comes after the check-ins for the same reason: one save per fix.
    const find = finds.find((f) =>
      haversineDistance(position.latitude, position.longitude, f.lat, f.lon) <= FIND_PICKUP_RADIUS_M)
    if (find) takeFind(find)
  }, [position, pois, finds, visitedPois]) // eslint-disable-line react-hooks/exhaustive-deps

  // Offline has no GPS rule, so a tap picks the find up. Online, the player walks to it.
  const handleFindClick = useCallback((id: string) => {
    const find = finds.find((f) => f.id === id)
    if (!find) return
    const dist = position
      ? Math.round(haversineDistance(position.latitude, position.longitude, find.lat, find.lon))
      : null
    if (mode === 'offline' || (dist !== null && dist <= FIND_PICKUP_RADIUS_M)) takeFind(find)
    else if (dist !== null) showToast(t('find_walk_closer', { radius: FIND_PICKUP_RADIUS_M, dist }))
  }, [finds, position, mode, takeFind, showToast, t])

  const handleSquadClick = useCallback(() => navigate('/squads', { replace: true }), [navigate])
  const handlePoiClick = useCallback((poi: Poi) => {
    if (panelCloseTimer.current) { clearTimeout(panelCloseTimer.current); panelCloseTimer.current = null }
    setIsPanelClosing(false)
    setSelectedPoi(poi)
    setSelectedFoodNodeId(null)
    setIsFoodPanelClosing(false)
    if (foodPanelCloseTimer.current) { clearTimeout(foodPanelCloseTimer.current); foodPanelCloseTimer.current = null }
    // Offline: no GPS, so check-in fires on tap instead of on proximity.
    if (mode === 'offline' && !visitedPois.has(poi.id) && !isPoiLocked(poi, profile)) {
      checkIn(poi)
    } else if (mode === 'offline' && visitedPois.has(poi.id)) {
      meetAt(poi.id)
    }
  }, [mode, visitedPois, checkIn, meetAt, profile])

  // The "next stop" bar: a ready reward first, then the nearest open landmark.
  const readySquadName = squadMarkers.find((m) => m.ready)?.name ?? null
  // Before the places open, only the landmarks near the player show.
  const near = position ? { lat: position.latitude, lon: position.longitude } : focus
  const mapPois = useMemo(() => {
    if (placesOpen) return pois
    if (!near) return []
    return pois.filter((p) => poiTier(p) === 'landmark'
      && haversineDistance(near.lat, near.lon, p.lat, p.lon) <= GUIDE_LANDMARK_RADIUS_M)
  }, [pois, placesOpen, near?.lat, near?.lon]) // eslint-disable-line react-hooks/exhaustive-deps
  const nextGoal = useMemo(
    () => pickNextGoal({ profile, readySquadName, pois: mapPois, visitedPois, position }),
    [profile, readySquadName, mapPois, visitedPois, position],
  )
  const walkLocked = isWeeklyWalkLocked(profile)
  const panelOpen = !!selectedPoi || !!selectedFoodNodeId || !!selectedShrineNodeId || weeklyWalkOpen

  const goalPoi = (nextGoal?.kind === 'poi' || nextGoal?.kind === 'invite') && !panelOpen ? nextGoal.poi : null
  const goalPoint = useMemo(() => (goalPoi ? { lat: goalPoi.lat, lon: goalPoi.lon } : null), [goalPoi])

  // The pins on the map: every landmark, plus the small places near the middle
  // of the screen. The next stop and the open place always keep their pin.
  const pinnedPoi = selectedPoi ?? goalPoi
  const visiblePois = useMemo(() => poisInView(mapPois, view, pinnedPoi), [mapPois, view, pinnedPoi])

  // The trail of the week: its area, and how many of its stops the player has.
  const trail = useMemo(() => {
    const stops = pois.filter((p) => p.trail)
    if (stops.length === 0) return null
    return { area: stops[0].trail!.area, stops, done: stops.filter((s) => visitedPois.has(s.id)).length }
  }, [pois, visitedPois])

  // Shows the nearest open stop and its panel. As with the next stop bar, it
  // does not check in.
  const handleTrail = useCallback(() => {
    if (!trail) return
    const open = trail.stops.filter((s) => !visitedPois.has(s.id))
    if (open.length === 0) return
    const m = (s: Poi) => (position ? haversineDistance(position.latitude, position.longitude, s.lat, s.lon) : 0)
    const stop = open.reduce((best, s) => (m(s) < m(best) ? s : best))
    focusRef.current?.(stop.lat, stop.lon)
    if (panelCloseTimer.current) { clearTimeout(panelCloseTimer.current); panelCloseTimer.current = null }
    setIsPanelClosing(false)
    setSelectedPoi(stop)
    setSelectedFoodNodeId(null)
    setSelectedShrineNodeId(null)
  }, [trail, visitedPois, position])

  const handleClose = useCallback(() => {
    setIsPanelClosing(true)
    panelCloseTimer.current = setTimeout(() => {
      setSelectedPoi(null)
      setIsPanelClosing(false)
      panelCloseTimer.current = null
    }, 300)
  }, [])

  // Where a trip sets out: the player, to the metre.
  const origin = useMemo(
    () => (position ? { lat: position.latitude, lon: position.longitude } : undefined),
    [position],
  )

  const handleFoodNodeClick = useCallback((id: string) => {
    if (foodPanelCloseTimer.current) { clearTimeout(foodPanelCloseTimer.current); foodPanelCloseTimer.current = null }
    setIsFoodPanelClosing(false)
    setSelectedFoodNodeId(id)
    setSelectedPoi(null)
    setIsPanelClosing(false)
    if (panelCloseTimer.current) { clearTimeout(panelCloseTimer.current); panelCloseTimer.current = null }
  }, [])

  const handleFoodPanelClose = useCallback(() => {
    setIsFoodPanelClosing(true)
    foodPanelCloseTimer.current = setTimeout(() => {
      setSelectedFoodNodeId(null)
      setIsFoodPanelClosing(false)
      foodPanelCloseTimer.current = null
    }, 300)
  }, [])

  const handleStartFood = useCallback((creatureIds: string[], durationMs: number) => {
    if (!selectedFoodNodeId) return
    startFoodExpedition(selectedFoodNodeId, creatureIds, durationMs, origin)
    handleFoodPanelClose()
  }, [selectedFoodNodeId, startFoodExpedition, handleFoodPanelClose, origin])

  const handleShrineNodeClick = useCallback((id: string) => {
    if (shrinePanelCloseTimer.current) { clearTimeout(shrinePanelCloseTimer.current); shrinePanelCloseTimer.current = null }
    setIsShrinePanelClosing(false)
    setSelectedShrineNodeId(id)
    setSelectedPoi(null)
    setSelectedFoodNodeId(null)
  }, [])

  const handleGoal = useCallback(() => {
    if (!nextGoal) return
    if (nextGoal.kind === 'egg' || nextGoal.kind === 'hatch') navigate('/creatures', { replace: true })
    else if (nextGoal.kind === 'squad') navigate('/squads', { replace: true })
    else if (nextGoal.kind === 'chest') navigate('/profile', { replace: true })
    else if (nextGoal.kind === 'food' || nextGoal.kind === 'lore') {
      // The guide points at a dish or a lore scroll: show it and open its panel.
      const node = nextGoal.kind === 'food'
        ? profile.foodNodes.find((n) => n.id === nextGoal.id)
        : profile.shrineNodes.find((n) => n.id === nextGoal.id)
      if (node) focusRef.current?.(node.lat, node.lon)
      if (nextGoal.kind === 'food') handleFoodNodeClick(nextGoal.id)
      else handleShrineNodeClick(nextGoal.id)
    } else {
      // Shows the landmark and its panel. It does not check in, in any mode:
      // the player still has to walk there, or tap the pin in offline mode.
      focusRef.current?.(nextGoal.poi.lat, nextGoal.poi.lon)
      if (panelCloseTimer.current) { clearTimeout(panelCloseTimer.current); panelCloseTimer.current = null }
      setIsPanelClosing(false)
      setSelectedPoi(nextGoal.poi)
    }
  }, [nextGoal, navigate, profile.foodNodes, profile.shrineNodes, handleFoodNodeClick, handleShrineNodeClick])

  const handleShrinePanelClose = useCallback(() => {
    setIsShrinePanelClosing(true)
    shrinePanelCloseTimer.current = setTimeout(() => {
      setSelectedShrineNodeId(null)
      setIsShrinePanelClosing(false)
      shrinePanelCloseTimer.current = null
    }, 300)
  }, [])

  const handleStartShrine = useCallback((creatureIds: string[]) => {
    if (!selectedShrineNodeId) return
    startShrineExpedition(selectedShrineNodeId, creatureIds, origin)
    handleShrinePanelClose()
  }, [selectedShrineNodeId, startShrineExpedition, handleShrinePanelClose, origin])

  const handleCollectShrine = useCallback(() => {
    if (!selectedShrineNodeId) return
    const result = collectShrineNode(selectedShrineNodeId)
    if (result) {
      const items: RewardItem[] = [
        { type: 'xp', amount: result.xp },
        { type: 'coins', amount: result.coins },
      ]
      if (result.egg) items.push({ type: 'egg' })
      result.levelUps.forEach((lu) => items.push({ type: 'level_up', amount: lu.newLevel, label: lu.species, creatureId: lu.creatureId, fromLevel: lu.fromLevel }))
      const node = profile.shrineNodes.find((n) => n.id === selectedShrineNodeId)
      const place = node?.poiName ?? ''
      showReward({
        emoji: '📜', spriteId: 'item_lore', title: t('lore_found_title'),
        subtitle: t(result.newCard ? 'lore_found_subtitle' : 'lore_found_again_subtitle', { place }),
        story: node ? LORE_STORIES[node.poiId] : undefined,
        items,
      })
    }
    handleShrinePanelClose()
  }, [selectedShrineNodeId, collectShrineNode, handleShrinePanelClose, showReward, t, profile.shrineNodes])

  const handleWeeklyWalkOpen = useCallback(() => {
    if (weeklyWalkCloseTimer.current) { clearTimeout(weeklyWalkCloseTimer.current); weeklyWalkCloseTimer.current = null }
    setIsWeeklyWalkClosing(false)
    setWeeklyWalkOpen(true)
    setSelectedPoi(null)
    setSelectedFoodNodeId(null)
    setSelectedShrineNodeId(null)
  }, [])

  const handleWeeklyWalkClose = useCallback(() => {
    setIsWeeklyWalkClosing(true)
    weeklyWalkCloseTimer.current = setTimeout(() => {
      setWeeklyWalkOpen(false)
      setIsWeeklyWalkClosing(false)
      weeklyWalkCloseTimer.current = null
    }, 300)
  }, [])

  // One reward screen for every food that came home together.
  const showFoodReward = useCallback((results: FoodCollectResult[]) => {
    if (results.length === 0) return
    const items: RewardItem[] = []
    for (const r of results) items.push({ type: 'food', label: r.food.name, emoji: r.food.emoji, spriteId: `food_${r.food.id}` })
    for (const r of results) {
      r.levelUps.forEach((lu) => items.push({ type: 'level_up', amount: lu.newLevel, label: lu.species, creatureId: lu.creatureId, fromLevel: lu.fromLevel }))
    }
    const first = results[0].food
    showReward({
      emoji: first.emoji,
      spriteId: `food_${first.id}`,
      title: t('food_expedition_complete_title'),
      subtitle: t('food_expedition_complete_subtitle', { food: results.map((r) => r.food.name).join(', ') }),
      items,
    })
  }, [showReward, t])

  const handleCollectFood = useCallback(() => {
    if (!selectedFoodNodeId) return
    const result = collectFoodNode(selectedFoodNodeId)
    if (result) showFoodReward([result])
    handleFoodPanelClose()
  }, [selectedFoodNodeId, collectFoodNode, handleFoodPanelClose, showFoodReward])

  // The creatures bring the food home by themselves: once a food trip is
  // back, the food goes to the pantry without a tap on the map. This runs when
  // a trip returns (`tripClock`) and when the app opens with trips that came
  // home while it was closed. It waits while another reward screen shows, so
  // it never replaces one.
  useEffect(() => {
    if (pendingReward) return
    showFoodReward(collectReturnedFoodNodes())
  }, [tripClock, profile.foodNodes, pendingReward]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <MapView
        position={position}
        appearance={profile.appearance}
        pois={visiblePois}
        visitedPois={visitedPois}
        onPoiClick={handlePoiClick}
        squadMarkers={squadMarkers}
        onSquadClick={handleSquadClick}
        companions={companions}
        trips={trips}
        claimMarkers={claimMarkers}
        onClaimClick={handleSquadClick}
        foodNodeMarkers={foodNodeMarkers}
        onFoodNodeClick={handleFoodNodeClick}
        shrineNodeMarkers={shrineNodeMarkers}
        onShrineNodeClick={handleShrineNodeClick}
        findMarkers={findMarkers}
        onFindClick={handleFindClick}
        onViewChange={handleViewChange}
        onBearingChange={setBearing}
        compassResetRef={compassResetRef}
        onAwayChange={setCameraAway}
        recenterRef={recenterRef}
        focusRef={focusRef}
        goal={goalPoint}
        paused={!onMapTab}
      />

      <div hidden={!onMapTab}>
      <div style={{
        position: 'absolute', top: 'calc(env(safe-area-inset-top) + 12px)', left: 12, right: 12,
        display: 'flex', flexDirection: 'column', gap: 8,
        pointerEvents: 'none',
      }}>
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'flex-start',
        }}>
          <div style={{ pointerEvents: 'auto', justifySelf: 'start' }}>
            <LevelCapsule level={profile.level} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            {/* Today's steps. A tap opens the journal with the month calendar. */}
            <button
              type="button"
              onClick={() => setJournalOpen(true)}
              aria-label={t('journal_open')}
              style={{ pointerEvents: 'auto', background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', WebkitTapHighlightColor: 'transparent' }}
            >
              <StepCounter steps={steps} distanceM={distanceM} />
            </button>
            {gpsLoading && (
              <div style={{
                ...hudTag, color: '#6A5843', fontSize: 12,
                padding: '4px 10px',
              }}>
                {t('hud_locating')}
              </div>
            )}
            {gpsError && !position && (
              <div style={{
                ...hudTag,
                borderColor: '#A8361F',
                color: '#A8361F', fontSize: 12,
                padding: '4px 10px',
              }}>
                {t('hud_gps_unavailable')}
              </div>
            )}
            {trail && placesOpen && trail.done < trail.stops.length && (
              <button
                type="button"
                data-testid="trail-chip"
                onClick={handleTrail}
                style={{
                  ...hudTag, pointerEvents: 'auto', cursor: 'pointer',
                  minHeight: 32, padding: '4px 10px', fontSize: 12, fontFamily: 'inherit',
                  borderColor: indigo, color: indigo,
                  WebkitTapHighlightColor: 'transparent',
                }}
              >
                {t('trail_chip', { area: trail.area, done: trail.done, total: trail.stops.length })}
              </button>
            )}
          </div>
          <div style={{ pointerEvents: 'auto', justifySelf: 'end' }}>
            <CoinCapsule />
          </div>
        </div>


        {/* Compass: right-aligned inside the column so it always sits below
            the week strip and never overlaps it, whatever its height. Only
            shown once the map is rotated off north, where it also acts as
            the "reset rotation" button. */}
        {Math.abs(bearing) > 0.5 && (
          <div style={{
            alignSelf: 'flex-end', marginTop: 4,
            pointerEvents: 'auto',
          }}>
          <motion.button initial={{ scale: 0 }} animate={{ scale: 1 }} transition={popSpring}
            onClick={() => compassResetRef.current?.()}
            title={t('map_reset_to_north')}
            style={{
              width: 44, height: 44, borderRadius: 10, padding: 0,
              ...hudTag,
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              WebkitTapHighlightColor: 'transparent',
            }}
          >
            <svg
              width="28" height="28"
              viewBox="-14 -14 28 28"
              style={{
                transform: `rotate(${-bearing}deg)`,
                transition: 'transform 0.1s linear',
                display: 'block',
              }}
            >
              <polygon points="0,-11 -5.5,0 5.5,0" fill="#A8361F" />
              <polygon points="0,11 -5.5,0 5.5,0" fill="white" stroke="#CDBF9F" strokeWidth="0.5" />
              <circle r="2" fill="#33281E" />
            </svg>
          </motion.button>
          </div>
        )}

        {/* Recenter: only once the player has moved the camera away from
            their avatar. The camera does not follow the player until then. */}
        {cameraAway && (
          <div style={{ alignSelf: 'flex-end', pointerEvents: 'auto' }}>
          <motion.button initial={{ scale: 0 }} animate={{ scale: 1 }} transition={popSpring}
            onClick={() => recenterRef.current?.()}
            aria-label={t('map_recenter')}
            title={t('map_recenter')}
            style={{
              width: 44, height: 44, borderRadius: 10, padding: 0,
              ...hudTag,
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              WebkitTapHighlightColor: 'transparent',
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2.2" strokeLinecap="round" style={{ display: 'block' }}>
              <circle cx="12" cy="12" r="7" />
              <circle cx="12" cy="12" r="2.6" fill={accent} stroke="none" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
          </motion.button>
          </div>
        )}
      </div>

      {selectedPoi && (
        <PoiDetailPanel
          poi={selectedPoi}
          isVisited={visitedPois.has(selectedPoi.id)}
          isLocked={isPoiLocked(selectedPoi, profile)}
          position={position}
          onClose={handleClose}
          isClosing={isPanelClosing}
        />
      )}

      {/* The next thing to do: a slim bar above the two bottom buttons. It hides
          while a panel is open, because the panel covers this part of the map. */}
      {nextGoal && !panelOpen && (
        <div style={{
          position: 'absolute', left: 16, right: 16, zIndex: 8,
          bottom: 'calc(env(safe-area-inset-bottom) + 140px)',
        }}>
          <NextGoalCard goal={nextGoal} onAct={handleGoal} />
        </div>
      )}

      {/* The first steps guide: a short note on what just opened, above the next stop bar. */}
      {guideCardOpen(profile) && !panelOpen && (
        <div style={{
          position: 'absolute', left: 16, right: 16, zIndex: 9,
          bottom: 'calc(env(safe-area-inset-bottom) + 196px)',
        }}>
          <GuideCard profile={profile} kind={profile.guide.step as GuideCardKind} onClose={closeGuideCard} />
        </div>
      )}

      {/* The first food came home: a reminder to feed it to the first creature.
          It waits until the reward screen of the food closes. */}
      {feedTipOpen(profile) && !panelOpen && !pendingReward && (
        <div style={{
          position: 'absolute', left: 16, right: 16, zIndex: 9,
          bottom: 'calc(env(safe-area-inset-bottom) + 196px)',
        }}>
          <GuideCard
            profile={profile}
            kind="feed"
            onClose={closeFeedTip}
            action={{
              label: t('guide_feed_action'),
              onClick: () => {
                closeFeedTip()
                navigate('/creatures', { replace: true, state: { creatureId: profile.hatchedCreatures[0].id } })
              },
            }}
          />
        </div>
      )}

      {/* Weekly walk floating button - bottom left above nav */}
      <motion.button initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...popSpring, delay: 0.25 }}
        onClick={walkLocked
          ? () => showToast(t('weekly_walk_locked', { level: WEEKLY_WALK_UNLOCK_LEVEL }))
          : handleWeeklyWalkOpen}
        style={{
          position: 'absolute',
          bottom: 'calc(env(safe-area-inset-bottom) + 88px)',
          left: 16,
          display: 'flex', alignItems: 'center', gap: 7,
          minHeight: 44, padding: '0 13px 0 8px',
          ...hudTag,
          background: 'rgba(198,230,218,0.78)',
          ...(profile.weeklyWalk && !profile.weeklyWalk.rewardClaimed && {
            background: stamp, borderColor: stamp, color: paperLight,
          }),
          ...(walkLocked && { background: 'rgba(226,211,174,0.8)', color: inkHint, borderColor: inkHint }),
          cursor: 'pointer',
          WebkitTapHighlightColor: 'transparent',
          fontSize: 15, fontWeight: 500, fontFamily: 'inherit',
          zIndex: 8,
        }}
      >
        {walkLocked ? (
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ margin: '0 2px' }}>
            <rect x="5" y="11" width="14" height="9" rx="1.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
        ) : (
          <EmojiSprite id="item_sneaker" emoji="🚶" size={22} />
        )}
        <span>{t('weekly_walk_button')}</span>
        {profile.tickets > 0 && !profile.weeklyWalk && !walkLocked && (
          <span style={{
            background: accent, color: paperLight,
            borderRadius: 6, fontSize: 11, fontWeight: 600,
            padding: '1px 6px', marginLeft: 2,
          }}>
            {profile.tickets}🎟️
          </span>
        )}
      </motion.button>

      {/* News - bottom right, mirroring the weekly walk button on the left.
          Kept as a compact icon so a long localized "Weekly Walk" label can
          never collide with it. */}
      <motion.button initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...popSpring, delay: 0.35 }}
        onClick={() => setNewsOpen(true)}
        aria-label={t('news_open')}
        style={{
          position: 'absolute',
          bottom: 'calc(env(safe-area-inset-bottom) + 88px)',
          right: 16,
          width: 44, height: 44, padding: 0,
          ...hudTag,
          background: 'rgba(243,220,154,0.8)',
          cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          WebkitTapHighlightColor: 'transparent',
          zIndex: 8,
        }}
      >
        <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 5h13v14H6a2 2 0 0 1-2-2V5z" /><path d="M17 9h3v8a2 2 0 0 1-2 2" /><path d="M8 9h5" /><path d="M8 13h5" />
        </svg>
        {unreadCount(newsPosts, profile.lastReadNewsAt) > 0 && (
          <span style={{
            position: 'absolute', top: 6, right: 6,
            width: 9, height: 9, borderRadius: '50%',
            background: stamp, border: `1.5px solid ${paperLight}`,
          }} />
        )}
      </motion.button>

      {selectedShrineNode && (
        <LorePanel
          node={selectedShrineNode}
          position={position}
          onStart={handleStartShrine}
          onCollect={handleCollectShrine}
          onClose={handleShrinePanelClose}
          isClosing={isShrinePanelClosing}
        />
      )}

      {selectedFoodNode && (
        <FoodNodePanel
          node={selectedFoodNode}
          position={position}
          onStart={handleStartFood}
          onCollect={handleCollectFood}
          onClose={handleFoodPanelClose}
          isClosing={isFoodPanelClosing}
        />
      )}

      {(weeklyWalkOpen || isWeeklyWalkClosing) && (
        <WeeklyWalkPanel
          onClose={handleWeeklyWalkClose}
          isClosing={isWeeklyWalkClosing}
        />
      )}

      {journalOpen && <JournalOverlay onClose={() => setJournalOpen(false)} />}

      {newsOpen && <NewsOverlay onClose={() => setNewsOpen(false)} />}
      </div>
    </div>
  )
}
