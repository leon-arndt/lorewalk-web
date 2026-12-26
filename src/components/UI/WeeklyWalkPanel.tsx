import { useCallback, useEffect, useState } from 'react'
import { useProfile } from '@/contexts/ProfileContext'
import { useReward } from '@/contexts/RewardContext'
import { useLocale } from '@/contexts/LocaleContext'
import {
  WEEKLY_WALK_TARGET_STEPS, PARTY_WALK_TARGET_STEPS, TICKET_COST_COINS,
  playerProgressSteps, isWalkComplete, isWalkExpired, localDateKey,
} from '@/lib/profile'
import {
  PARTY_MAX, partyTotal, createParty, inviteToParty, joinParty, declineParty, fetchPartyMembers, fetchPartyInvites,
  type PartyInvite, type PartyMember,
} from '@/lib/walkParty'
import { loneBadgeKey } from '@/data/loneBadges'
import { useFriendList } from '@/hooks/useFriends'
import type { RewardItem } from '@/types'
import { paperCardStyle, paperSheet } from '@/lib/paper'
import { EmojiSprite } from '@/components/UI/EmojiSprite'
import { Icon } from '@/components/UI/Icons'
import { forest, ink, inkSoft, paperLight, stamp } from '@/lib/theme'
import { Chip, CloseButton, InkButton, Mono, NoteCard, Stamp } from '@/components/UI/Journal'
import { motion } from 'motion/react'
import { panelMotion } from '@/lib/motion'
import { useSheetDrag } from '@/hooks/useSheetDrag'
import { SheetHandle } from '@/components/UI/SheetHandle'

interface Props {
  onClose: () => void
  isClosing?: boolean
}

const WALK_XP = 75
const PARTY_POLL_MS = 15_000

const panelStyle = {
  position: 'absolute' as const, bottom: 0, left: 0, right: 0,
  ...paperSheet,
  boxShadow: '0 -3px 0 rgba(51,40,30,0.12)',
  borderRadius: '10px 10px 0 0',
  padding: '10px 20px',
  paddingBottom: 'calc(env(safe-area-inset-bottom) + 92px)',
  maxHeight: '88vh', overflowY: 'auto' as const,
  zIndex: 10,
}

const titleStyle = { margin: 0, fontSize: 24, fontWeight: 600, lineHeight: '28px', letterSpacing: '-0.01em', color: ink } as const
const kicker = { display: 'block', fontWeight: 500, letterSpacing: '0.08em', textTransform: 'uppercase', color: inkSoft } as const
const typed = { display: 'block', fontSize: 12, lineHeight: '18px', color: inkSoft } as const
const optionStyle = {
  ...paperCardStyle, display: 'block', width: '100%', padding: '10px 12px 12px', textAlign: 'left' as const,
  fontFamily: 'inherit', cursor: 'pointer',
}

function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = Math.min(100, (value / max) * 100)
  return (
    <div style={{ height: 8, background: 'rgba(51,40,30,0.12)', borderRadius: 4, overflow: 'hidden' }}>
      <div style={{
        height: '100%', background: forest,
        width: `${pct}%`, transition: 'width 0.6s ease',
      }} />
    </div>
  )
}

export function WeeklyWalkPanel({ onClose, isClosing = false }: Props) {
  const { profile, buyTicket, joinWeeklyWalk, claimWeeklyWalkReward, expireWeeklyWalkIfStale, socialUserId } = useProfile()
  const { showReward, showToast } = useReward()
  const { t, locale } = useLocale()
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const { sheet, handle } = useSheetDrag(onClose, { expandable: false })

  useEffect(() => {
    expireWeeklyWalkIfStale()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 2000)
    return () => clearInterval(t)
  }, [])

  const walk = profile.weeklyWalk
  const isExpired = walk && isWalkExpired(walk, now)
  const partyId = walk && !isExpired && !walk.rewardClaimed ? walk.partyId : null
  const online = !!socialUserId

  // The party on the server: read while the panel is open.
  const [members, setMembers] = useState<PartyMember[] | null>(null)
  const [reload, setReload] = useState(0)
  const loadMembers = useCallback(async () => { setReload((n) => n + 1) }, [])
  useEffect(() => {
    if (!partyId || !online) return
    let cancelled = false
    const load = () => { void fetchPartyMembers(partyId).then((rows) => { if (!cancelled && rows) setMembers(rows) }) }
    load()
    const id = setInterval(load, PARTY_POLL_MS)
    return () => { cancelled = true; clearInterval(id) }
  }, [partyId, online, reload])

  // The invites of friends, while the player has no walk this week.
  const [invites, setInvites] = useState<PartyInvite[]>([])
  const wantsInvites = online && !walk
  useEffect(() => {
    if (!wantsInvites || !socialUserId) return
    let cancelled = false
    void fetchPartyInvites(socialUserId).then((rows) => { if (!cancelled && rows) setInvites(rows) })
    return () => { cancelled = true }
  }, [wantsInvites, socialUserId])

  const header = (
    <>
      <SheetHandle handle={handle} style={{ margin: '-10px -20px 0', padding: '10px 0 16px' }} />
      <CloseButton onClick={onClose} style={{ position: 'absolute', top: 8, right: 10 }} />
    </>
  )

  const steps = (n: number) => n.toLocaleString(locale)
  const month = localDateKey(new Date(now)).slice(0, 7)
  const monthName = new Date(now).toLocaleDateString(locale, { month: 'long' })
  const badgeName = t(loneBadgeKey(month))

  // ── Expired walk ─────────────────────────────────────────────────────────────
  if (walk && isExpired) {
    return (
      <motion.div {...panelMotion(isClosing)} {...sheet} style={panelStyle}>
        {header}
        <div style={{ textAlign: 'center', padding: '8px 0 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12, color: inkSoft }}><Icon name="clock" size={44} /></div>
          <h2 style={{ ...titleStyle, margin: '0 0 6px' }}>{t('weekly_walk_ended')}</h2>
          <p style={{ margin: '0 0 20px', fontSize: 13, lineHeight: 1.5, color: inkSoft }}>
            {t('weekly_walk_ended_desc')}
          </p>
          <InkButton
            onClick={() => { expireWeeklyWalkIfStale(); onClose() }}
            data-sfx="close"
            style={{ minHeight: 48, padding: '0 28px', fontSize: 15 }}
          >
            {t('guide_got_it')}
          </InkButton>
        </div>
      </motion.div>
    )
  }

  // ── Active walk ───────────────────────────────────────────────────────────────
  if (walk && !walk.rewardClaimed) {
    const mine = playerProgressSteps(walk, profile.dailySteps, now)
    const isParty = !!walk.partyId
    const target = walk.totalTargetSteps
    const walked = isParty && members && socialUserId ? partyTotal(members, socialUserId, mine) : mine
    const complete = isParty ? walked >= target : isWalkComplete(walk, profile.dailySteps, now)

    function handleClaim() {
      const result = claimWeeklyWalkReward()
      if (!result) return
      const items: RewardItem[] = [
        { type: 'xp', amount: WALK_XP },
        { type: 'coins', amount: result.coins },
        { type: 'egg', label: t('weekly_rare_egg') },
      ]
      if (result.loneBadge) items.push({ type: 'badge', label: t(loneBadgeKey(result.loneBadge)) })
      showReward({
        emoji: '🎉',
        title: t('weekly_walk_complete_title'),
        subtitle: isParty
          ? t('weekly_party_complete_subtitle', { steps: steps(target) })
          : t('weekly_walk_complete_subtitle', { steps: steps(target) }),
        items,
      })
      onClose()
    }

    return (
      <motion.div {...panelMotion(isClosing)} {...sheet} style={panelStyle}>
        {header}

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, paddingRight: 40 }}>
          <EmojiSprite id="item_sneaker" emoji="🚶" size={40} />
          <div style={{ minWidth: 0 }}>
            <h2 style={titleStyle}>{isParty ? t('weekly_party_walk_title') : t('weekly_walk_title')}</h2>
            <Mono style={typed}>
              {isParty ? t('weekly_party_goal', { steps: steps(target) }) : t('weekly_walk_goal', { steps: steps(target) })}
            </Mono>
          </div>
        </div>

        <NoteCard style={{ marginBottom: 16, padding: '10px 12px 12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0 10px', flexWrap: 'wrap', marginBottom: 8 }}>
            <span style={{ fontSize: 15, fontWeight: 500, color: ink }}>
              {isParty ? t('weekly_party_progress') : t('weekly_walk_progress')}
            </span>
            <Mono style={{ fontSize: 12, lineHeight: '18px', fontWeight: 500, color: ink }}>
              {t('weekly_steps_of', { done: steps(walked), goal: steps(target) })}
            </Mono>
          </div>
          <ProgressBar value={walked} max={target} />
        </NoteCard>

        {isParty && (
          <PartyRoster
            partyId={walk.partyId as string}
            members={members}
            myId={socialUserId}
            mySteps={mine}
            onChanged={loadMembers}
          />
        )}

        {complete ? (
          <InkButton
            onClick={handleClaim}
            style={{
              width: '100%', minHeight: 52, fontSize: 15, fontWeight: 600,
              background: stamp, color: paperLight,
              animation: 'rewardPop 0.4s cubic-bezier(0.16,1,0.3,1)',
            }}
          >
            {t('weekly_claim')}
          </InkButton>
        ) : (
          <div style={{
            padding: '10px 14px', borderRadius: 6, border: '1.5px dashed #8C7A5C', textAlign: 'center',
          }}>
            <Mono style={typed}>
              {t('weekly_walk_counting')}
            </Mono>
          </div>
        )}
      </motion.div>
    )
  }

  // ── Reward already claimed (walk still in state but done) ────────────────────
  if (walk?.rewardClaimed) {
    return (
      <motion.div {...panelMotion(isClosing)} {...sheet} style={panelStyle}>
        {header}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '8px 0 20px' }}>
          <div style={{ marginBottom: 10 }}><EmojiSprite id="item_badge" emoji="🏅" size={56} /></div>
          <h2 style={{ ...titleStyle, margin: '0 0 6px' }}>{t('weekly_reward_claimed')}</h2>
          <Mono style={typed}>{t('weekly_next_starts_monday')}</Mono>
        </div>
      </motion.div>
    )
  }

  // ── Not joined ────────────────────────────────────────────────────────────────
  const canBuyTicket = profile.coins >= TICKET_COST_COINS
  const hasTicket = profile.tickets > 0
  const hasBadge = profile.loneBadges.includes(month)

  async function handleStartParty() {
    if (busy || !hasTicket) return
    setBusy(true)
    const id = await createParty(profile.displayName)
    setBusy(false)
    if (!id) { showToast(t('weekly_party_error')); return }
    joinWeeklyWalk(id)
  }

  async function handleJoin(invite: PartyInvite) {
    if (busy || !hasTicket) return
    setBusy(true)
    const result = await joinParty(invite.partyId, profile.displayName)
    setBusy(false)
    if (result === 'joined') { joinWeeklyWalk(invite.partyId); return }
    if (result === 'no_invite') setInvites((list) => list.filter((i) => i.partyId !== invite.partyId))
    showToast(t(result === 'busy' ? 'weekly_party_busy' : result === 'no_invite' ? 'weekly_party_gone' : 'weekly_party_error'))
  }

  async function handleDecline(invite: PartyInvite) {
    if (busy) return
    setBusy(true)
    const ok = await declineParty(invite.partyId)
    setBusy(false)
    if (ok) setInvites((list) => list.filter((i) => i.partyId !== invite.partyId))
    else showToast(t('weekly_party_error'))
  }

  return (
    <motion.div {...panelMotion(isClosing)} {...sheet} style={panelStyle}>
      {header}

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10, paddingRight: 40 }}>
        <EmojiSprite id="item_sneaker" emoji="🚶" size={44} />
        <h2 style={titleStyle}>{t('weekly_walk_title')}</h2>
      </div>
      <p style={{ margin: '0 0 14px', fontSize: 13, color: inkSoft, lineHeight: 1.5 }}>
        {t('weekly_walk_intro')}
      </p>

      {invites.map((invite) => (
        <NoteCard key={invite.partyId} taped style={{ marginBottom: 14, padding: '12px 12px 10px' }}>
          <div style={{ fontSize: 15, fontWeight: 500, color: ink, marginBottom: 4 }}>
            {t('weekly_party_invite_from', { name: invite.fromName })}
          </div>
          <Mono style={{ ...typed, marginBottom: 10 }}>
            {t('weekly_party_desc', { steps: steps(PARTY_WALK_TARGET_STEPS), n: PARTY_MAX - 1 })}
          </Mono>
          <div style={{ display: 'flex', gap: 8 }}>
            <InkButton onClick={() => void handleJoin(invite)} disabled={busy || !hasTicket} style={{ flex: 1 }}>
              {t('weekly_party_join')}
            </InkButton>
            <InkButton variant="paper" onClick={() => void handleDecline(invite)} disabled={busy} style={{ flex: 1 }}>
              {t('weekly_party_decline')}
            </InkButton>
          </div>
        </NoteCard>
      ))}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
        <button
          type="button"
          onClick={() => joinWeeklyWalk()}
          disabled={!hasTicket}
          style={{ ...optionStyle, opacity: hasTicket ? 1 : 0.6 }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: ink, marginBottom: 2 }}>{t('weekly_solo_title')}</div>
              <Mono style={typed}>
                {t(hasBadge ? 'weekly_solo_desc_owned' : 'weekly_solo_desc', {
                  steps: steps(WEEKLY_WALK_TARGET_STEPS), badge: badgeName, month: monthName,
                })}
              </Mono>
            </div>
            <Stamp tilt={6} style={{ flexShrink: 0, marginTop: 4, opacity: hasBadge ? 0.45 : 1 }}>{badgeName}</Stamp>
          </div>
        </button>

        <button
          type="button"
          onClick={() => void handleStartParty()}
          disabled={!hasTicket || !online || busy}
          style={{ ...optionStyle, opacity: hasTicket && online ? 1 : 0.6 }}
        >
          <div style={{ fontSize: 15, fontWeight: 600, color: ink, marginBottom: 2 }}>{t('weekly_party_title')}</div>
          <Mono style={typed}>
            {online
              ? t('weekly_party_desc', { steps: steps(PARTY_WALK_TARGET_STEPS), n: PARTY_MAX - 1 })
              : t('weekly_party_offline')}
          </Mono>
        </button>
      </div>

      <div style={{ ...paperCardStyle, padding: '10px 12px 12px', marginBottom: 14 }}>
        <Mono style={{ ...kicker, marginBottom: 8 }}>
          {t('weekly_rewards_title')}
        </Mono>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px' }}>
          {[
            { icon: '⭐', sprite: 'item_xp', text: `+${WALK_XP} XP` },
            { icon: '🪙', sprite: 'item_coins', text: t('weekly_reward_coins', { min: 80, max: 120 }) },
            { icon: '🥚', sprite: 'item_egg', text: t('weekly_rare_egg') },
          ].map((r) => (
            <div key={r.sprite} style={{
              display: 'flex', alignItems: 'center', gap: 6, minWidth: 0,
              fontSize: 13, fontWeight: 500, color: ink,
            }}>
              <EmojiSprite id={r.sprite} emoji={r.icon} size={22} /> {r.text}
            </div>
          ))}
        </div>
      </div>

      <NoteCard style={{
        padding: '8px 8px 8px 12px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
      }}>
        <div style={{ minWidth: 0, minHeight: 44, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 500, color: ink }}>
            {profile.tickets === 1 ? t('weekly_tickets_one') : t('weekly_tickets_many', { n: profile.tickets })}
          </div>
          <Mono style={{ display: 'block' }}>{hasTicket ? t('weekly_ticket_note') : t('weekly_need_ticket')}</Mono>
        </div>
        {!hasTicket && (
          <InkButton
            variant="paper"
            onClick={() => buyTicket()}
            disabled={!canBuyTicket}
            style={{ flexShrink: 0, padding: '0 12px', fontSize: 13, display: 'flex', alignItems: 'center', gap: 5 }}
          >
            {t('weekly_buy_ticket')} <EmojiSprite id="item_coins" emoji="🪙" size={18} /> {TICKET_COST_COINS}
          </InkButton>
        )}
      </NoteCard>
    </motion.div>
  )
}

// The members of a party, with their steps, and the invites that wait.
function PartyRoster({ partyId, members, myId, mySteps, onChanged }: {
  partyId: string
  members: PartyMember[] | null
  myId: string | null
  mySteps: number
  onChanged: () => Promise<void>
}) {
  const { profile } = useProfile()
  const { showToast } = useReward()
  const { t, locale } = useLocale()
  const friends = useFriendList(profile.id)
  const [picking, setPicking] = useState(false)
  const [sending, setSending] = useState(false)

  if (!myId) {
    return (
      <NoteCard style={{ marginBottom: 16, padding: '10px 12px' }}>
        <Mono style={typed}>{t('weekly_party_offline_progress')}</Mono>
      </NoteCard>
    )
  }

  const list = members ?? []
  const inParty = new Set(list.map((m) => m.playerId))
  const candidates = friends.filter((f) => !inParty.has(f.playerId))
  const full = list.length >= PARTY_MAX

  async function invite(friend: { playerId: string; displayName: string }) {
    if (sending) return
    setSending(true)
    const result = await inviteToParty(partyId, friend.playerId)
    setSending(false)
    setPicking(false)
    if (result === 'sent') showToast(t('weekly_party_sent', { name: friend.displayName }))
    else showToast(t(result === 'full' ? 'weekly_party_full' : result === 'already' ? 'weekly_party_already' : 'weekly_party_error'))
    await onChanged()
  }

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
        {list.map((m) => {
          const me = m.playerId === myId
          return (
            <div key={m.playerId} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
              minHeight: 40, padding: '0 12px', ...paperCardStyle,
            }}>
              <span style={{ fontSize: 15, fontWeight: me ? 600 : 500, color: ink, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {me ? t('weekly_party_you', { name: m.name }) : m.name}
              </span>
              {m.joined ? (
                <Mono style={{ fontSize: 12, color: ink, flexShrink: 0 }}>
                  {t('weekly_steps_n', { n: (me ? Math.max(m.steps, mySteps) : m.steps).toLocaleString(locale) })}
                </Mono>
              ) : (
                <Chip icon={<Icon name="clock" size={14} />} tone={inkSoft}>{t('weekly_party_invited')}</Chip>
              )}
            </div>
          )
        })}
      </div>

      {!full && !picking && (
        <InkButton variant="paper" onClick={() => setPicking(true)} style={{ width: '100%' }}>
          {t('weekly_party_invite_friend')}
        </InkButton>
      )}

      {picking && (
        <NoteCard style={{ padding: 10 }}>
          {candidates.length === 0 ? (
            <Mono style={typed}>{t('weekly_party_no_friends')}</Mono>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {candidates.map((f) => (
                <InkButton key={f.playerId} variant="paper" disabled={sending} onClick={() => void invite(f)} style={{ width: '100%' }}>
                  {f.displayName}
                </InkButton>
              ))}
            </div>
          )}
        </NoteCard>
      )}
    </div>
  )
}
