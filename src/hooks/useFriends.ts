import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase, UUID_RE } from '@/lib/supabase'
import { useConnectionMode } from '@/contexts/ConnectionModeContext'
import type { Translations } from '@/i18n/types'
import type { PlayerAppearance } from '@/types'
import { DEFAULT_APPEARANCE } from '@/data/cosmetics'

export interface AddFriendResult {
  ok: boolean
  key: keyof Translations
  vars?: Record<string, string | number>
}

export interface Friend {
  playerId: string
  displayName: string
  addedAt: string
  level: number
  totalSteps: number
  achievementIds: string[]
  // The avatar look the friend published, or null for a friend on an older build.
  appearance: PlayerAppearance | null
}

// Postgres "undefined column" and PostgREST "column not in the schema cache":
// the server does not have the appearance column yet (migration 20261129).
function isMissingColumn(error: { code?: string } | null): boolean {
  return error?.code === '42703' || error?.code === 'PGRST204'
}

export interface FriendCode {
  code: string
  expiresAt: string
}

// Alphanumeric without ambiguous chars (0/O, 1/I)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function makeCode(): string {
  const pick = () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  const part = (n: number) => Array.from({ length: n }, pick).join('')
  return `${part(4)}-${part(4)}`
}

const TTL_MS = 72 * 3_600_000

// Postgres unique-violation - collides on the UNIQUE(code) constraint.
const UNIQUE_VIOLATION = '23505'

const OFFLINE_CODE: FriendCode = {
  code: 'TEST-0000',
  expiresAt: new Date(Date.now() + TTL_MS).toISOString(),
}

const OFFLINE_FRIENDS: Friend[] = [
  {
    playerId: 'stub-1', displayName: 'Aria Tanaka',
    addedAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
    level: 8, totalSteps: 214_300,
    achievementIds: ['first_step', 'explorer', 'history_buff', 'nature_lover', 'streak_3', 'streak_7', 'level_5'],
    appearance: null,
  },
  {
    playerId: 'stub-2', displayName: 'Marcus Chen',
    addedAt: new Date(Date.now() - 6 * 86_400_000).toISOString(),
    level: 3, totalSteps: 58_900,
    achievementIds: ['first_step', 'explorer', 'streak_3'],
    appearance: null,
  },
]

// The friends of a player, with the stats that each friend published. Null
// when the read failed.
export async function fetchFriends(playerId: string): Promise<Friend[] | null> {
  const { data } = await supabase
    .from('friendships')
    .select('player_a, player_b, name_a, name_b, created_at')
    .or(`player_a.eq.${playerId},player_b.eq.${playerId}`)
  if (!data) return null

  const base = data.map((row) => ({
    playerId: row.player_a === playerId ? row.player_b : row.player_a,
    displayName: row.player_a === playerId ? row.name_b : row.name_a,
    addedAt: row.created_at,
  }))

  if (base.length === 0) return []

  // Best-effort: a friend who hasn't opened the app since this table shipped
  // simply has no row yet, so fall back to zeroed stats rather than dropping them.
  const ids = base.map((f) => f.playerId)
  type StatsRow = { player_id: string; level: number; total_steps: number; achievement_ids: string[]; appearance?: unknown }
  const withLook = await supabase
    .from('player_public_stats')
    .select('player_id, level, total_steps, achievement_ids, appearance')
    .in('player_id', ids)
  let stats = withLook.data as StatsRow[] | null
  if (isMissingColumn(withLook.error)) {
    const { data } = await supabase
      .from('player_public_stats')
      .select('player_id, level, total_steps, achievement_ids')
      .in('player_id', ids)
    stats = data as StatsRow[] | null
  }
  const statsById = new Map((stats ?? []).map((s) => [s.player_id, s]))

  return base.map((f) => {
    const s = statsById.get(f.playerId)
    return {
      ...f,
      level: s?.level ?? 1,
      totalSteps: s?.total_steps ?? 0,
      achievementIds: s?.achievement_ids ?? [],
      // A look from an older build lacks the newest fields, so fill them in.
      appearance: s?.appearance && typeof s.appearance === 'object'
        ? { ...DEFAULT_APPEARANCE, ...(s.appearance as Partial<PlayerAppearance>) }
        : null,
    }
  })
}

// The friend list only, for a picker. It writes nothing.
export function useFriendList(playerId: string): Friend[] {
  const { mode } = useConnectionMode()
  const [fetched, setFetched] = useState<Friend[]>([])
  const offline = mode === 'offline'
  useEffect(() => {
    if (offline || !UUID_RE.test(playerId)) return
    let cancelled = false
    void fetchFriends(playerId).then((list) => { if (!cancelled && list) setFetched(list) })
    return () => { cancelled = true }
  }, [playerId, offline])
  return offline ? OFFLINE_FRIENDS : fetched
}

export function useFriends(
  playerId: string,
  displayName: string,
  level: number,
  totalSteps: number,
  achievementIds: string[],
  appearance: PlayerAppearance,
) {
  const { mode } = useConnectionMode()
  const offline = mode === 'offline'
  // Online, the server only accepts the signed-in auth uid as the player id.
  // ProfileContext swaps profile.id to it after sign-in, so wait for that.
  const ready = !offline && UUID_RE.test(playerId)

  const [friendCode, setFriendCode] = useState<FriendCode | null>(null)
  const [friends, setFriends] = useState<Friend[]>([])
  // The player id whose code and friends are loaded. A new id loads again.
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const [codeFailed, setCodeFailed] = useState(false)

  // Offline mode shows the test code and the test friends at once.
  const [shownOffline, setShownOffline] = useState(false)
  if (offline !== shownOffline) {
    setShownOffline(offline)
    if (offline) {
      setFriendCode(OFFLINE_CODE)
      setFriends(OFFLINE_FRIENDS)
    }
  }

  // A new code takes the name of the moment. A rename alone must not load the
  // code and the friends again.
  const displayNameRef = useRef(displayName)
  useEffect(() => { displayNameRef.current = displayName })

  // Keep the stored display_name current: an existing code snapshots the name at
  // insert time, so a later rename would otherwise show stale to anyone adding you.
  useEffect(() => {
    if (!ready) return
    void supabase.from('friend_codes').update({ display_name: displayName }).eq('player_id', playerId)
  }, [playerId, displayName, ready])

  // Publish the stats friends see on our row (level, total steps, unlocked
  // achievements) - see player_public_stats in CLAUDE.md for the table shape.
  // Callers build achievementIds fresh each render, so depend on its contents:
  // the array identity alone would re-run this write on every render.
  const achievementKey = achievementIds.join(',')
  const appearanceKey = JSON.stringify(appearance)
  useEffect(() => {
    if (!ready) return
    // Steps tick on every GPS fix; batch a walk's updates into one write.
    const t = setTimeout(async () => {
      const row = {
        player_id: playerId,
        display_name: displayName,
        level,
        total_steps: totalSteps,
        achievement_ids: achievementKey ? achievementKey.split(',') : [],
        updated_at: new Date().toISOString(),
      }
      const { error } = await supabase.from('player_public_stats').upsert({ ...row, appearance: JSON.parse(appearanceKey) })
      // A server without the column refuses the whole row, so send the rest.
      if (isMissingColumn(error)) await supabase.from('player_public_stats').upsert(row)
    }, 5_000)
    return () => clearTimeout(t)
  }, [playerId, displayName, level, totalSteps, achievementKey, appearanceKey, ready])

  const insertCode = useCallback(async (): Promise<FriendCode | null> => {
    // Let the table default (now() + 72h) stamp expires_at server-side; read it
    // back rather than trusting the client clock.
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = makeCode()
      const { data, error } = await supabase
        .from('friend_codes')
        .insert({ player_id: playerId, display_name: displayNameRef.current, code })
        .select('expires_at')
        .single()
      if (error) console.warn('friend code insert failed', error.message)
      if (!error && data) {
        const fc = { code, expiresAt: data.expires_at }
        setFriendCode(fc)
        return fc
      }
      if (error?.code !== UNIQUE_VIOLATION) break
    }
    return null
  }, [playerId])

  const loadCode = useCallback(async () => {
    // Server-time filter (RPC compares against now()) so a skewed client clock
    // can't mislabel a code as expired or valid.
    const { data, error } = await supabase.rpc('get_active_friend_code', { p_player_id: playerId })

    // A read failure is not "no code" - bailing avoids inserting a duplicate row.
    if (error) {
      console.warn('get_active_friend_code failed', error.message)
      setCodeFailed(true)
      return
    }
    if (data?.[0]) {
      setFriendCode({ code: data[0].code, expiresAt: data[0].expires_at })
      setCodeFailed(false)
    } else {
      setCodeFailed(!(await insertCode()))
    }
  }, [playerId, insertCode])

  const loadFriends = useCallback(async () => {
    const list = await fetchFriends(playerId)
    if (list) setFriends(list)
  }, [playerId])

  const loadAll = useCallback(async () => {
    await Promise.all([loadCode(), loadFriends()])
    setLoadedFor(playerId)
  }, [playerId, loadCode, loadFriends])

  useEffect(() => {
    // Each setState in loadAll runs after a server call, not in this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ready) void loadAll()
  }, [ready, loadAll])

  // Resolves false when no new code came back, so the caller can say so.
  const regenerate = useCallback(async (): Promise<boolean> => {
    if (offline) {
      setFriendCode({ code: makeCode(), expiresAt: new Date(Date.now() + TTL_MS).toISOString() })
      return true
    }
    if (!ready) return false
    // Insert first; only drop the old codes once the new one is live, so a failed
    // insert never leaves the user pointing at a deleted code.
    const fc = await insertCode()
    setCodeFailed(!fc && !friendCode)
    if (!fc) return false
    await supabase.from('friend_codes').delete().eq('player_id', playerId).neq('code', fc.code)
    return true
  }, [playerId, offline, ready, friendCode, insertCode])

  const addFriend = useCallback(
    async (raw: string): Promise<AddFriendResult> => {
      const code = raw.trim().toUpperCase()

      if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
        return { ok: false, key: 'friends_format_error' }
      }

      if (offline) {
        if (code === friendCode?.code) return { ok: false, key: 'friends_own_code' }
        setFriends((prev) => [
          ...prev,
          {
            playerId: `stub-${Date.now()}`, displayName: 'Test Friend',
            addedAt: new Date().toISOString(),
            level: 1, totalSteps: 0, achievementIds: [], appearance: null,
          },
        ])
        return { ok: true, key: 'friends_added_test' }
      }

      // The server resolves the code and writes the friendship row. The
      // client has no insert right on friendships, so nobody can befriend a
      // player without holding their code.
      const { data, error } = await supabase.rpc('add_friend_by_code', {
        p_code: code,
        p_display_name: displayName,
      })
      const row = (data as { status: string; friend_name: string | null }[] | null)?.[0]
      if (error || !row) return { ok: false, key: 'friends_failed' }
      if (row.status === 'not_found') return { ok: false, key: 'friends_not_found' }
      if (row.status === 'own_code') return { ok: false, key: 'friends_own_code' }
      if (row.status === 'already') return { ok: false, key: 'friends_already' }

      await loadFriends()
      return { ok: true, key: 'friends_added', vars: { name: row.friend_name ?? '' } }
    },
    [displayName, offline, friendCode, loadFriends],
  )

  // The code card explains a blank code: still waiting for a session, or the
  // server refused.
  const codeStatus: 'ok' | 'waiting' | 'failed' = offline || friendCode ? 'ok' : !ready ? 'waiting' : codeFailed ? 'failed' : 'ok'

  const loading = !offline && loadedFor !== playerId

  return { friendCode, friends, loading, addFriend, regenerate, codeStatus, reloadFriends: loadFriends }
}
