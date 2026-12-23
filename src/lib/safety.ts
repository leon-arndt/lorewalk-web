import { supabase } from '@/lib/supabase'

// Block, unblock, report, and remove a friend.
// supabase/migrations/20261224000000_blocks_reports.sql holds the tables and
// the functions. Only the service role reads the reports.

export const REPORT_REASONS = ['name', 'harassment', 'cheating', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]
export type ReportResult = 'sent' | 'not_allowed' | 'already' | 'limit' | 'failed'
export const REPORT_NOTE_MAX = 500

export interface BlockedPlayer {
  playerId: string
  name: string
}

export async function removeFriend(playerId: string): Promise<boolean> {
  const { error } = await supabase.rpc('remove_friend', { p_player: playerId })
  if (error) console.warn('remove_friend failed', error.message)
  return !error
}

export async function blockPlayer(playerId: string): Promise<boolean> {
  const { error } = await supabase.rpc('block_player', { p_player: playerId })
  if (error) console.warn('block_player failed', error.message)
  return !error
}

export async function unblockPlayer(playerId: string): Promise<boolean> {
  const { error } = await supabase.rpc('unblock_player', { p_player: playerId })
  if (error) console.warn('unblock_player failed', error.message)
  return !error
}

export async function reportPlayer(playerId: string, reason: ReportReason, note: string): Promise<ReportResult> {
  const { data, error } = await supabase.rpc('report_player', {
    p_player: playerId, p_reason: reason, p_note: note.trim().slice(0, REPORT_NOTE_MAX),
  })
  if (error) { console.warn('report_player failed', error.message); return 'failed' }
  return (['sent', 'not_allowed', 'already', 'limit'] as const).find((s) => s === data) ?? 'failed'
}

// Null when the read failed.
export async function fetchBlocked(): Promise<BlockedPlayer[] | null> {
  const { data, error } = await supabase
    .from('player_blocks')
    .select('blocked, blocked_name')
    .order('created_at', { ascending: false })
  if (error || !data) return null
  return (data as { blocked: string; blocked_name: string }[]).map((r) => ({ playerId: r.blocked, name: r.blocked_name }))
}
