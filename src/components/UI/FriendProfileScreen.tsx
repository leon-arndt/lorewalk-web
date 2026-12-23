import { createPortal } from 'react-dom'
import { useState } from 'react'
import type { Friend } from '@/hooks/useFriends'
import { friendAchievementList, type FriendAchievement } from '@/lib/profile'
import { PlayerFaceIcon } from '@/components/UI/PlayerFaceIcon'
import { deterministicAppearance } from '@/data/cosmetics'
import { AchievementCard, BadgeDetailSheet } from '@/components/UI/BadgeDetailSheet'
import { InkButton, Mono, NoteCard, Stamp } from '@/components/UI/Journal'
import { ConfirmDialog } from '@/components/UI/ConfirmDialog'
import { ReportDialog } from '@/components/UI/ReportDialog'
import { useProfile } from '@/contexts/ProfileContext'
import { useReward } from '@/contexts/RewardContext'
import { blockPlayer, removeFriend, reportPlayer, type ReportReason } from '@/lib/safety'
import { UUID_RE } from '@/lib/supabase'
import { useLocale } from '@/contexts/LocaleContext'
import { forest, ink, inkHint, line, paperCard, paperShade } from '@/lib/theme'
import { MONO, paperSheet, SCRIM } from '@/lib/paper'
import { motion } from 'motion/react'
import { sheetIn, backdropIn } from '@/lib/motion'
import { sheetMaxHeight, useSheetDrag } from '@/hooks/useSheetDrag'
import { SheetHandle } from '@/components/UI/SheetHandle'

interface Props {
  friend: Friend
  onClose: () => void
  // Called after the player removes or blocks this friend. Without it the
  // sheet shows no safety actions.
  onGone?: () => void
}

function formatSince(iso: string): string {
  return new Date(iso).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function FriendProfileScreen({ friend, onClose, onGone }: Props) {
  const { t } = useLocale()
  const { socialUserId } = useProfile()
  const { showToast } = useReward()
  const [confirm, setConfirm] = useState<'remove' | 'block' | null>(null)
  const [reporting, setReporting] = useState(false)
  const [busy, setBusy] = useState(false)
  const name = friend.displayName
  const canManage = !!onGone && !!socialUserId && UUID_RE.test(friend.playerId)

  async function confirmAction() {
    if (!confirm || busy) return
    setBusy(true)
    const ok = confirm === 'remove' ? await removeFriend(friend.playerId) : await blockPlayer(friend.playerId)
    setBusy(false)
    if (!ok) { showToast(t('safety_failed')); return }
    showToast(t(confirm === 'remove' ? 'safety_removed' : 'safety_blocked', { name }))
    setConfirm(null)
    onGone?.()
  }

  async function sendReport(reason: ReportReason, note: string, alsoBlock: boolean) {
    if (busy) return
    setBusy(true)
    const result = await reportPlayer(friend.playerId, reason, note)
    const done = result === 'sent' || result === 'already'
    const blocked = done && alsoBlock ? await blockPlayer(friend.playerId) : false
    setBusy(false)
    if (result === 'failed' || result === 'not_allowed') { showToast(t('safety_failed')); return }
    showToast(
      result === 'limit' ? t('safety_report_limit')
      : result === 'already' ? t('safety_report_already', { name })
      : t('safety_report_sent'),
    )
    setReporting(false)
    if (blocked) onGone?.()
  }
  const { sheet, handle, expanded } = useSheetDrag(onClose)
  const [badge, setBadge] = useState<FriendAchievement | null>(null)
  const achievements = friendAchievementList(friend.achievementIds)
  const unlocked = achievements.filter((a) => a.unlocked)
  const locked = achievements.filter((a) => !a.unlocked)

  return createPortal(
    <motion.div {...backdropIn(SCRIM)}
      onClick={onClose}
      data-sfx="close"
      style={{
        position: 'fixed', inset: 0, zIndex: 76,
        display: 'flex', alignItems: 'flex-end',
      }}
    >
      <motion.div {...sheetIn} {...sheet}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%', ...sheetMaxHeight(expanded, '90vh'),
          ...paperSheet,
          borderRadius: '10px 10px 0 0',
          display: 'flex', flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <SheetHandle handle={handle} color={line} style={{ padding: '10px 0 8px' }} />

        <div style={{ overflowY: 'auto', padding: '18px 20px calc(28px + env(safe-area-inset-bottom))' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div style={{
              flexShrink: 0, padding: '5px 5px 14px', background: paperCard, border: `1px solid ${line}`, borderRadius: 6,
              boxShadow: '1px 2px 0 rgba(51,40,30,0.18)', transform: 'rotate(-3deg)',
            }}>
              <div style={{
                width: 72, height: 72, borderRadius: 2, background: paperShade,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <PlayerFaceIcon appearance={friend.appearance ?? deterministicAppearance(friend.playerId)} size={60} />
              </div>
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 24, fontWeight: 600, lineHeight: '30px', color: ink, overflowWrap: 'anywhere' }}>{friend.displayName}</div>
              <Mono style={{ display: 'block', marginTop: 2 }}>
                Friend since {formatSince(friend.addedAt)}
              </Mono>
              <Stamp tilt={-3} style={{ marginTop: 10 }}>
                {t('level_badge', { level: friend.level })}
              </Stamp>
            </div>
          </div>

          <NoteCard style={{ marginTop: 20, padding: '12px 0', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <div style={{ padding: '0 8px', textAlign: 'center', borderRight: `1px solid ${line}` }}>
              <div style={{ fontFamily: MONO, fontSize: 24, fontWeight: 500, lineHeight: '28px', color: ink }}>{friend.totalSteps.toLocaleString()}</div>
              <Mono>{t('friend_total_steps')}</Mono>
            </div>
            <div style={{ padding: '0 8px', textAlign: 'center' }}>
              <div style={{ fontFamily: MONO, fontSize: 24, fontWeight: 500, lineHeight: '28px', color: ink }}>{unlocked.length}/{achievements.length}</div>
              <Mono>Achievements</Mono>
            </div>
          </NoteCard>

          <h3 style={{ margin: '22px 0 10px', fontSize: 19, fontWeight: 500, lineHeight: '26px', color: ink }}>
            Achievements
          </h3>

          {unlocked.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, marginBottom: unlocked.length && locked.length ? 10 : 0 }}>
              {unlocked.map((a, i) => (
                <AchievementCard key={a.id} icon={a.icon} name={a.name} unlocked tilt={i % 2 ? 0.8 : -0.8} onClick={() => setBadge(a)} />
              ))}
            </div>
          )}

          {locked.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
              {locked.map((a) => (
                <AchievementCard key={a.id} icon={a.icon} name={a.name} unlocked={false} onClick={() => setBadge(a)} />
              ))}
            </div>
          )}

          {canManage && (
            <div style={{ marginTop: 26, paddingTop: 14, borderTop: `1px solid ${line}`, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <InkButton variant="paper" onClick={() => setConfirm('remove')} style={{ flex: '1 1 auto', fontSize: 13 }}>
                {t('safety_remove')}
              </InkButton>
              <InkButton variant="danger" onClick={() => setConfirm('block')} style={{ flex: '1 1 auto', fontSize: 13 }}>
                {t('safety_block')}
              </InkButton>
              <InkButton variant="danger" onClick={() => setReporting(true)} style={{ flex: '1 1 auto', fontSize: 13 }}>
                {t('safety_report')}
              </InkButton>
            </div>
          )}
        </div>
      </motion.div>

      <div onClick={(e) => e.stopPropagation()}>
        <ConfirmDialog
          open={confirm !== null}
          danger
          title={t(confirm === 'block' ? 'safety_block_title' : 'safety_remove_title', { name })}
          body={t(confirm === 'block' ? 'safety_block_body' : 'safety_remove_body', { name })}
          confirmLabel={t(confirm === 'block' ? 'safety_block_confirm' : 'safety_remove_confirm')}
          cancelLabel={t('safety_cancel')}
          onConfirm={() => void confirmAction()}
          onCancel={() => setConfirm(null)}
        />
        {reporting && (
          <ReportDialog name={name} busy={busy} onSend={(r, n, b) => void sendReport(r, n, b)} onCancel={() => setReporting(false)} />
        )}
      </div>

      {badge && (
        <BadgeDetailSheet
          icon={
            <span style={{ fontSize: 64, filter: badge.unlocked ? undefined : 'grayscale(1)', opacity: badge.unlocked ? 1 : 0.5 }}>
              {badge.icon}
            </span>
          }
          name={badge.name}
          description={badge.description}
          status={badge.unlocked ? 'Unlocked' : 'Not yet unlocked'}
          statusColor={badge.unlocked ? forest : inkHint}
          onClose={() => setBadge(null)}
        />
      )}
    </motion.div>,
    document.body,
  )
}
