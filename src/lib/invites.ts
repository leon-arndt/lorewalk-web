import type { Egg, PlaceInvite, PlayerProfile } from '@/types'
import type { Translations } from '@/i18n/types'
import { createEggFor } from '@/lib/profile'
import { supabase } from '@/lib/supabase'

// "Meet me there": a player asks a friend to a place that the player visited.
// The place shows as the next stop on the friend's map. When the friend comes
// within 50 m before the invite expires, both get coins and an egg of the type
// of the place. GameDesign.md "Meet me there" holds the rules.
export const INVITE_DAYS = 7
export const INVITE_MAX_OPEN = 3
export const INVITE_COINS = 30
export const INVITE_MEET_RADIUS_M = 50

export function isInviteOpen(inv: PlaceInvite, now: number): boolean {
  return !inv.metAt && now < new Date(inv.expiresAt).getTime()
}

type T = (key: keyof Translations, vars?: Record<string, string | number>) => string

// "3 days left" for a day or more, else "5 hours left".
export function inviteTimeLeft(inv: PlaceInvite, now: number, t: T): string {
  const ms = new Date(inv.expiresAt).getTime() - now
  return ms >= 86_400_000
    ? t('invite_days_left', { n: Math.floor(ms / 86_400_000) })
    : t('invite_hours_left', { n: Math.max(1, Math.ceil(ms / 3_600_000)) })
}

export type InviteRefusal = 'too_many' | 'already'

// One open invite for each friend and place, and a few open invites at a time.
export function inviteRefusal(profile: PlayerProfile, toPlayerId: string, poiId: string, now: number): InviteRefusal | null {
  const open = profile.invitesOut.filter((i) => isInviteOpen(i, now))
  if (open.some((i) => i.toPlayerId === toPlayerId && i.poiId === poiId)) return 'already'
  if (open.length >= INVITE_MAX_OPEN) return 'too_many'
  return null
}

// crypto.randomUUID() needs a secure context, and a phone on the dev server over
// the LAN has none. The server takes any version 4 uuid.
function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function makeInvite(
  profile: PlayerProfile,
  to: { id: string; name: string },
  poi: { id: string; name: string; category: string; lat: number; lon: number },
  now: number,
): PlaceInvite {
  return {
    id: uuid(),
    fromPlayerId: profile.id,
    fromName: profile.displayName,
    toPlayerId: to.id,
    toName: to.name,
    poiId: poi.id,
    poiName: poi.name,
    poiCategory: poi.category,
    lat: poi.lat,
    lon: poi.lon,
    sentAt: new Date(now).toISOString(),
    expiresAt: new Date(now + INVITE_DAYS * 86_400_000).toISOString(),
    metAt: null,
    rewardedAt: null,
  }
}

export interface InviteReward { fromName: string; poiName: string; coins: number; egg: boolean }

function payOut(profile: PlayerProfile, inv: PlaceInvite): { coins: number; eggs: Egg[]; egg: boolean } {
  const egg = profile.eggs.length < profile.maxEggSlots
  return {
    coins: profile.coins + INVITE_COINS,
    eggs: egg ? [...profile.eggs, createEggFor(inv.poiId, inv.poiName, inv.poiCategory)] : profile.eggs,
    egg,
  }
}

// The receiver is at the place: marks the open invites there as met and pays
// out each one. Returns null when no invite is open at the place.
export function meetInvitesAt(profile: PlayerProfile, poiId: string, now: number): { profile: PlayerProfile; rewards: InviteReward[] } | null {
  const due = profile.invitesIn.filter((i) => i.poiId === poiId && isInviteOpen(i, now))
  if (due.length === 0) return null
  const iso = new Date(now).toISOString()
  let next = profile
  const rewards: InviteReward[] = []
  for (const inv of due) {
    const pay = payOut(next, inv)
    next = { ...next, coins: pay.coins, eggs: pay.eggs }
    rewards.push({ fromName: inv.fromName, poiName: inv.poiName, coins: INVITE_COINS, egg: pay.egg })
  }
  const ids = new Set(due.map((i) => i.id))
  next = {
    ...next,
    invitesIn: next.invitesIn.map((i) => (ids.has(i.id) ? { ...i, metAt: iso, rewardedAt: iso, metReported: false } : i)),
  }
  return { profile: next, rewards }
}

// The sender takes the reward of an invite that the friend met.
export function claimInviteReward(profile: PlayerProfile, inviteId: string, now: number): { profile: PlayerProfile; reward: InviteReward } | null {
  const inv = profile.invitesOut.find((i) => i.id === inviteId)
  if (!inv || !inv.metAt || inv.rewardedAt) return null
  const pay = payOut(profile, inv)
  const iso = new Date(now).toISOString()
  return {
    reward: { fromName: inv.toName, poiName: inv.poiName, coins: INVITE_COINS, egg: pay.egg },
    profile: {
      ...profile,
      coins: pay.coins,
      eggs: pay.eggs,
      invitesOut: profile.invitesOut.map((i) => (i.id === inviteId ? { ...i, rewardedAt: iso } : i)),
    },
  }
}

// ─── Server ──────────────────────────────────────────────────────────────────
// supabase/migrations/20261218000000_place_invites.sql holds the table and the
// functions. The server checks the friendship, the limits, and the expiry.

export type SendResult = 'sent' | 'not_friend' | 'too_many' | 'already' | 'failed'

export async function sendInviteToServer(inv: PlaceInvite): Promise<SendResult> {
  const { data, error } = await supabase.rpc('send_place_invite', {
    p_id: inv.id,
    p_to: inv.toPlayerId,
    p_from_name: inv.fromName,
    p_poi_id: inv.poiId,
    p_poi_name: inv.poiName,
    p_poi_category: inv.poiCategory,
    p_lat: inv.lat,
    p_lon: inv.lon,
  })
  if (error) { console.warn('send_place_invite failed', error.message); return 'failed' }
  return (['sent', 'not_friend', 'too_many', 'already'] as const).find((s) => s === data) ?? 'failed'
}

export async function reportMeet(id: string): Promise<boolean> {
  const { error } = await supabase.rpc('meet_place_invite', { p_id: id })
  if (error) console.warn('meet_place_invite failed', error.message)
  return !error
}

interface InviteRow {
  id: string
  from_player: string
  to_player: string
  from_name: string
  poi_id: string
  poi_name: string
  poi_category: string
  lat: number
  lon: number
  created_at: string
  expires_at: string
  met_at: string | null
}

export async function fetchInvites(playerId: string): Promise<InviteRow[] | null> {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const { data, error } = await supabase
    .from('place_invites')
    .select('id, from_player, to_player, from_name, poi_id, poi_name, poi_category, lat, lon, created_at, expires_at, met_at')
    .or(`from_player.eq.${playerId},to_player.eq.${playerId}`)
    .gt('created_at', since)
  if (error) { console.warn('place_invites read failed', error.message); return null }
  return data as InviteRow[]
}

// Adds the invites that friends sent, and the meetings of the invites that
// this player sent. `reported` holds the meetings that the server now knows.
// Returns the same profile when nothing changed.
export function mergeInvites(profile: PlayerProfile, rows: InviteRow[], reported: ReadonlySet<string>): PlayerProfile {
  let changed = false
  const byId = new Map(rows.map((r) => [r.id, r]))

  const invitesIn = profile.invitesIn.map((i) => {
    const row = byId.get(i.id)
    if (i.metAt && !i.metReported && (reported.has(i.id) || row?.met_at)) { changed = true; return { ...i, metReported: true } }
    return i
  })
  const known = new Set(invitesIn.map((i) => i.id))
  for (const r of rows) {
    if (r.to_player !== profile.id || known.has(r.id)) continue
    changed = true
    invitesIn.push({
      id: r.id, fromPlayerId: r.from_player, fromName: r.from_name, toPlayerId: r.to_player, toName: profile.displayName,
      poiId: r.poi_id, poiName: r.poi_name, poiCategory: r.poi_category, lat: r.lat, lon: r.lon,
      sentAt: r.created_at, expiresAt: r.expires_at,
      // Met on another device: that device paid the reward.
      metAt: r.met_at, rewardedAt: r.met_at, metReported: !!r.met_at,
    })
  }

  const invitesOut = profile.invitesOut.map((i) => {
    const row = byId.get(i.id)
    if (!i.metAt && row?.met_at) { changed = true; return { ...i, metAt: row.met_at } }
    return i
  })

  return changed ? { ...profile, invitesIn, invitesOut } : profile
}
