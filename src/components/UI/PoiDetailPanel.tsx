import { useState } from 'react'
import { useConnectionMode } from '@/contexts/ConnectionModeContext'
import { useLocale } from '@/contexts/LocaleContext'
import { useWikipediaExtract } from '@/hooks/useWikipediaExtract'
import { useProfile } from '@/contexts/ProfileContext'
import { paperCardStyle, paperSheet } from '@/lib/paper'
import { haversineDistance } from '@/lib/mapUtils'
import { poiTier } from '@/lib/places'
import { PlayerFaceIcon } from '@/components/UI/PlayerFaceIcon'
import { PremiumModal } from '@/components/UI/PremiumModal'
import { deterministicAppearance } from '@/data/cosmetics'
import { useFriendList } from '@/hooks/useFriends'
import { INVITE_DAYS, INVITE_MAX_OPEN, inviteTimeLeft, isInviteOpen } from '@/lib/invites'
import type { Poi, PlayerPosition } from '@/types'
import { CATEGORY_LABEL } from '@/i18n/categories'
import { categoryCss, forest, indigo, ink, inkSoft, line, ochre, paperShade, ochreInk, edge, stamp } from '@/lib/theme'
import { Chip, CloseButton, InkButton, Mono, Stamp } from '@/components/UI/Journal'
import { motion } from 'motion/react'
import { panelMotion } from '@/lib/motion'
import { useSheetDrag } from '@/hooks/useSheetDrag'
import { SheetHandle } from '@/components/UI/SheetHandle'
import { CategoryBadge, Icon, type IconName } from '@/components/UI/Icons'

const CHECKIN_RADIUS_M = 50

interface PoiDetailPanelProps {
  poi: Poi
  isVisited: boolean
  isLocked?: boolean
  position: PlayerPosition | null
  onClose: () => void
  isClosing?: boolean
}

export function PoiDetailPanel({ poi, isVisited, isLocked = false, position, onClose, isClosing = false }: PoiDetailPanelProps) {
  const { mode } = useConnectionMode()
  const { t } = useLocale()
  const wikiExtract = useWikipediaExtract(poi.learnMoreUrl)
  const { profile, sendInvite } = useProfile()
  const friends = useFriendList(profile.id)
  const { sheet, handle } = useSheetDrag(onClose, { expandable: false })
  const [pickingFriend, setPickingFriend] = useState(false)
  const [sending, setSending] = useState(false)
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null)
  const [showPremiumModal, setShowPremiumModal] = useState(false)
  const [now] = useState(Date.now)
  // Friends who asked the player to meet at this place.
  const invitedHere = profile.invitesIn.filter((i) => i.poiId === poi.id && isInviteOpen(i, now))

  async function handleSend(friendId: string, friendName: string) {
    setSending(true)
    const result = await sendInvite({ id: friendId, name: friendName }, poi)
    setSending(false)
    setPickingFriend(false)
    const text =
      result === 'sent' ? t('invite_sent', { name: friendName, days: INVITE_DAYS })
      : result === 'too_many' ? t('invite_too_many', { max: INVITE_MAX_OPEN })
      : result === 'already' ? t('invite_already', { name: friendName })
      : result === 'not_friend' ? t('invite_not_friend')
      : t('invite_failed')
    setNote({ text, ok: result === 'sent' })
  }
  const tier = poiTier(poi)
  const tierLabel = poi.trail
    ? t('poi_trail_stop')
    : poi.kind !== 'permanent'
      ? t('poi_event')
      : tier === 'marker' ? t('poi_tier_marker') : tier === 'spot' ? t('poi_tier_spot') : t('poi_landmark')
  const tierIcon: IconName = poi.trail ? 'trail' : poi.kind !== 'permanent' ? 'clock' : tier === 'marker' ? 'plaque' : tier === 'spot' ? 'spot' : 'flag'
  const category = poi.category && CATEGORY_LABEL[poi.category]
    ? { id: poi.category, label: t(CATEGORY_LABEL[poi.category]) }
    : null

  const distanceM = position
    ? Math.round(haversineDistance(position.latitude, position.longitude, poi.lat, poi.lon))
    : null

  const wash = categoryCss(poi.category ?? '')

  return (
    <motion.div {...panelMotion(isClosing)} {...sheet} style={{
      position: 'absolute',
      bottom: 0, left: 0, right: 0,
      ...paperSheet,
      boxShadow: '0 -3px 0 rgba(51,40,30,0.12)',
      borderRadius: '10px 10px 0 0',
      padding: '10px 20px',
      paddingBottom: 'calc(env(safe-area-inset-bottom) + 92px)',
      zIndex: 10,
    }}>
      <SheetHandle handle={handle} style={{ margin: '-10px -20px 0', padding: '10px 0 6px' }} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minHeight: 44, minWidth: 0, padding: '4px 0' }}>
          {category && (
            <Chip icon={<CategoryBadge category={category.id} size={20} />} style={{ paddingLeft: 3 }}>
              {category.label}
            </Chip>
          )}
          {tierLabel !== category?.label && (
            <Chip icon={<Icon name={tierIcon} size={14} />} tone={inkSoft}>{tierLabel}</Chip>
          )}
          {poi.points !== undefined && (
            <Chip icon={<Icon name="star" size={14} />} tone={forest}>{t('poi_pts', { pts: poi.points })}</Chip>
          )}
          {distanceM !== null && mode === 'online' && (
            <Chip icon={<Icon name="walk" size={14} />} tone={inkSoft} style={{ textTransform: 'none' }}>
              {distanceM < 1000 ? `${distanceM} m` : `${(distanceM / 1000).toFixed(1)} km`}
            </Chip>
          )}
        </div>
        <CloseButton onClick={onClose} style={{ marginRight: -8 }} />
      </div>

      <h2 style={{ margin: '2px 0 8px', fontSize: 24, fontWeight: 600, color: ink, lineHeight: '30px', letterSpacing: '-0.01em' }}>
        {poi.name}
      </h2>
      {isLocked && (
        <div style={{ margin: '0 0 10px' }}>
          <Stamp color={ochreInk} tilt={-2}>{t('poi_premium_locked')}</Stamp>
        </div>
      )}
      {poi.trail && (
        <div style={{ margin: '0 0 10px' }}>
          <Stamp color={indigo} tilt={-2}>{t('poi_trail_of_week', { area: poi.trail.area })}</Stamp>
        </div>
      )}
      {invitedHere.map((inv) => (
        <div key={inv.id} data-testid="invite-banner" style={{
          ...paperCardStyle, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
          padding: '8px 10px 8px 12px', margin: '0 0 10px', borderColor: stamp,
        }}>
          <span style={{ fontSize: 13, fontWeight: 500, color: stamp }}>{t('invite_banner', { name: inv.fromName })}</span>
          <Chip icon={<Icon name="clock" size={14} />} tone={inkSoft} style={{ textTransform: 'none', flexShrink: 0 }}>{inviteTimeLeft(inv, now, t)}</Chip>
        </div>
      ))}
      {(wikiExtract || poi.description) && (
        <p style={{
          margin: 0, padding: '0 0 0 10px', fontSize: 13, color: inkSoft, lineHeight: 1.55,
          borderLeft: `3px solid ${wash}`,
        }}>
          {wikiExtract ?? poi.description}
        </p>
      )}
      {wikiExtract ? (
        <Mono style={{ display: 'block', margin: '6px 0 0 13px' }}>
          {t('poi_from_wikipedia')}
        </Mono>
      ) : poi.source && (
        <Mono style={{ display: 'block', margin: '6px 0 0 13px' }}>
          {t('poi_source', { source: poi.source })}
        </Mono>
      )}

      <div style={{ marginTop: 18 }}>
        {isVisited ? (
          <div>
            <div style={{
              ...paperCardStyle,
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
              padding: '8px 8px 8px 12px',
              marginBottom: pickingFriend || note ? 10 : 0,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <Icon name="check" size={18} style={{ color: forest }} />
                <span style={{ fontSize: 13, fontWeight: 500, color: forest }}>{t('poi_visited')}</span>
              </div>
              <InkButton
                data-testid="invite-button"
                variant={pickingFriend ? 'paper' : 'ink'}
                disabled={sending}
                onClick={() => { setPickingFriend((v) => !v); setNote(null) }}
                style={{ flexShrink: 0, padding: '0 12px', fontSize: 13 }}
              >
                {pickingFriend ? t('invite_cancel') : t('invite_button')}
              </InkButton>
            </div>

            {note && (
              <div data-testid="invite-note" style={{ padding: '10px 14px', borderRadius: 6, textAlign: 'center', border: `1px solid ${note.ok ? line : stamp}` }}>
                <Mono style={{ fontSize: 12, lineHeight: '18px', color: note.ok ? ink : stamp }}>{note.text}</Mono>
              </div>
            )}

            {pickingFriend && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Mono style={{ display: 'block', fontWeight: 500, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  {friends.length > 0 ? t('invite_pick_friend') : t('invite_no_friends')}
                </Mono>
                {friends.map((f) => (
                  <button
                    key={f.playerId}
                    data-testid="invite-friend"
                    disabled={sending}
                    onClick={() => void handleSend(f.playerId, f.displayName)}
                    style={{
                      ...paperCardStyle,
                      display: 'flex', alignItems: 'center', gap: 10, minHeight: 48,
                      padding: '6px 12px', cursor: 'pointer', textAlign: 'left',
                      fontFamily: 'inherit', WebkitTapHighlightColor: 'transparent',
                    }}
                  >
                    <div style={{
                      position: 'relative', width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
                      background: paperShade, border: `1px solid ${edge}`, overflow: 'hidden',
                    }}>
                      <div style={{
                        position: 'absolute', inset: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        <PlayerFaceIcon appearance={f.appearance ?? deterministicAppearance(f.playerId)} size={24} />
                      </div>
                    </div>
                    <span style={{ fontSize: 15, fontWeight: 500, color: ink }}>{f.displayName}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : isLocked ? (
          <div>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: inkSoft, fontWeight: 500, textAlign: 'center' }}>
              {t('poi_premium_locked_desc')}
            </p>
            <InkButton
              onClick={() => setShowPremiumModal(true)}
              style={{ width: '100%', background: ochre, color: ink }}
            >
              🛡️ Unlock with Premium
            </InkButton>
          </div>
        ) : mode === 'online' ? (
          <div style={{
            padding: '12px 14px', borderRadius: 6, textAlign: 'center',
            border: '1.5px dashed #8C7A5C',
          }}>
            <Mono style={{ fontSize: 12, lineHeight: '18px', color: inkSoft }}>
              {t('poi_get_closer', { radius: CHECKIN_RADIUS_M })}
              {distanceM !== null && ' ' + t('poi_currently_away', { dist: distanceM })}
            </Mono>
          </div>
        ) : null}
      </div>

      {showPremiumModal && (
        <PremiumModal
          context={`Unlock ${poi.name} and every other Premium landmark`}
          onClose={() => setShowPremiumModal(false)}
        />
      )}
    </motion.div>
  )
}
