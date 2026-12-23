import { supabase } from '@/lib/supabase'
import { PARTY_WALK_TARGET_STEPS, weekStart } from '@/lib/profile'

// The party walk: up to 4 friends walk PARTY_WALK_TARGET_STEPS together in one week.
// supabase/migrations/20261223000000_walk_parties.sql holds the table and the
// functions. Each member reports their own steps, and each app adds up the
// rows of the party. GameDesign.md "Weekly Walk" holds the rules.
export const PARTY_MAX = 4

export interface PartyMember {
  playerId: string
  name: string
  joined: boolean
  steps: number
}

export interface PartyInvite {
  partyId: string
  fromName: string
}

interface MemberRow {
  party_id: string
  player_id: string
  name: string
  invited_by_name: string | null
  joined_at: string | null
  steps: number
}

// The week of the server: the date of Monday 00:00 UTC.
function currentWeek(now = Date.now()): string {
  return weekStart(now).slice(0, 10)
}

// The party total. The own count on the server can lag behind the device, so
// the higher of the two counts.
export function partyTotal(members: PartyMember[], myId: string, mySteps: number): number {
  let total = 0
  for (const m of members) {
    if (!m.joined) continue
    total += m.playerId === myId ? Math.max(m.steps, mySteps) : m.steps
  }
  return Math.min(PARTY_WALK_TARGET_STEPS, total)
}

export async function createParty(name: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('create_walk_party', { p_name: name })
  if (error || typeof data !== 'string') { console.warn('create_walk_party failed', error?.message); return null }
  return data
}

export type PartyInviteResult = 'sent' | 'not_member' | 'not_friend' | 'full' | 'already' | 'failed'

export async function inviteToParty(partyId: string, friendId: string): Promise<PartyInviteResult> {
  const { data, error } = await supabase.rpc('invite_to_walk_party', { p_party: partyId, p_friend: friendId })
  if (error) { console.warn('invite_to_walk_party failed', error.message); return 'failed' }
  return (['sent', 'not_member', 'not_friend', 'full', 'already'] as const).find((s) => s === data) ?? 'failed'
}

export type PartyJoinResult = 'joined' | 'no_invite' | 'busy' | 'failed'

export async function joinParty(partyId: string, name: string): Promise<PartyJoinResult> {
  const { data, error } = await supabase.rpc('join_walk_party', { p_party: partyId, p_name: name })
  if (error) { console.warn('join_walk_party failed', error.message); return 'failed' }
  return (['joined', 'no_invite', 'busy'] as const).find((s) => s === data) ?? 'failed'
}

export async function declineParty(partyId: string): Promise<boolean> {
  const { error } = await supabase.rpc('decline_walk_party', { p_party: partyId })
  if (error) console.warn('decline_walk_party failed', error.message)
  return !error
}

export async function reportPartySteps(partyId: string, steps: number): Promise<boolean> {
  const { error } = await supabase.rpc('report_walk_steps', { p_party: partyId, p_steps: Math.round(steps) })
  if (error) console.warn('report_walk_steps failed', error.message)
  return !error
}

export async function fetchPartyMembers(partyId: string): Promise<PartyMember[] | null> {
  const { data, error } = await supabase
    .from('walk_party_members')
    .select('party_id, player_id, name, invited_by_name, joined_at, steps')
    .eq('party_id', partyId)
  if (error) { console.warn('walk_party_members read failed', error.message); return null }
  return (data as MemberRow[])
    .map((r) => ({ playerId: r.player_id, name: r.name, joined: !!r.joined_at, steps: r.steps }))
    .sort((a, b) => Number(b.joined) - Number(a.joined) || b.steps - a.steps)
}

// The open invites of this week for the player.
export async function fetchPartyInvites(playerId: string): Promise<PartyInvite[] | null> {
  const { data, error } = await supabase
    .from('walk_party_members')
    .select('party_id, player_id, name, invited_by_name, joined_at, steps')
    .eq('player_id', playerId)
    .eq('week_start', currentWeek())
    .is('joined_at', null)
  if (error) { console.warn('walk_party_members read failed', error.message); return null }
  return (data as MemberRow[]).map((r) => ({ partyId: r.party_id, fromName: r.invited_by_name ?? '' }))
}
