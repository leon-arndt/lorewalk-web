import { useState } from 'react'
import { useProfile } from '@/contexts/ProfileContext'
import { useLocale } from '@/contexts/LocaleContext'
import { useReward } from '@/contexts/RewardContext'
import type { PlaceInvite } from '@/types'
import { INVITE_COINS, INVITE_DAYS, inviteTimeLeft, isInviteOpen } from '@/lib/invites'
import { CategoryBadge, Icon } from '@/components/UI/Icons'
import { Chip, InkButton, Mono, SectionTitle } from '@/components/UI/Journal'
import { paperCardStyle } from '@/lib/paper'
import { forest, ink, inkSoft, line, pencil } from '@/lib/theme'

const SHOWN = 12

// "Meet me there": the invites that friends sent, and the invites that the
// player sent. A met invite that the player sent waits for the claim.
export function InvitesSection() {
  const { profile, claimInvite, devSeedInvite, devMeetInvite } = useProfile()
  const { t } = useLocale()
  const { showReward } = useReward()
  const [now] = useState(Date.now)

  const rows = [
    ...profile.invitesIn.map((inv) => ({ inv, out: false })),
    ...profile.invitesOut.map((inv) => ({ inv, out: true })),
  ]
    // A reward to claim first, then the open invites, then the newest.
    .sort((a, b) => rank(b.inv, b.out, now) - rank(a.inv, a.out, now) || b.inv.sentAt.localeCompare(a.inv.sentAt))
    .slice(0, SHOWN)

  function claim(id: string) {
    const reward = claimInvite(id)
    if (!reward) return
    showReward({
      emoji: '📍',
      title: t('invites_title'),
      subtitle: t('invite_reward_subtitle', { name: reward.fromName, place: reward.poiName }),
      items: [{ type: 'coins', amount: reward.coins }, ...(reward.egg ? [{ type: 'egg' as const }] : [])],
    })
  }

  return (
    <section data-testid="invites-section">
      <SectionTitle
        note={import.meta.env.DEV ? (
          <button
            onClick={devSeedInvite}
            style={{ font: 'inherit', color: 'inherit', padding: '4px 8px', borderRadius: 10, background: 'none', border: `1px dashed ${line}`, cursor: 'pointer' }}
          >
            + test invite {/* i18n-ignore: dev build only */}
          </button>
        ) : undefined}
      >
        {t('invites_title')}
      </SectionTitle>

      {rows.length === 0 ? (
        <div style={{ border: `1.5px dashed ${pencil}`, borderRadius: 6, padding: '16px 18px', fontSize: 13, lineHeight: 1.5, color: inkSoft, textAlign: 'center' }}>
          {t('invites_empty', { days: INVITE_DAYS, coins: INVITE_COINS })}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {rows.map(({ inv, out }) => {
            const open = isInviteOpen(inv, now)
            const toClaim = out && !!inv.metAt && !inv.rewardedAt
            return (
              <div key={inv.id} data-testid="invite-row" style={{
                display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '8px 10px 8px 12px',
                ...(open || toClaim ? paperCardStyle : { borderRadius: 6, border: `1px dashed ${line}` }),
              }}>
                <CategoryBadge category={inv.poiCategory} size={34} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 500, lineHeight: '20px', color: ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {inv.poiName}
                  </div>
                  <Mono style={{ display: 'block', marginTop: 1 }}>
                    {out ? t('invites_to', { name: inv.toName }) : t('invites_from', { name: inv.fromName })}
                  </Mono>
                </div>
                <div style={{ flexShrink: 0 }}>
                  {toClaim ? (
                    <InkButton data-testid="invite-claim" onClick={() => claim(inv.id)} style={{ padding: '0 14px', fontSize: 13 }}>
                      {t('invites_claim')}
                    </InkButton>
                  ) : inv.metAt ? (
                    <Chip icon={<Icon name="check" size={14} />} tone={forest}>{t('invites_met')}</Chip>
                  ) : open ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Chip icon={<Icon name="clock" size={14} />} tone={inkSoft} style={{ textTransform: 'none' }}>{inviteTimeLeft(inv, now, t)}</Chip>
                      {import.meta.env.DEV && out && (
                        <button
                          onClick={() => devMeetInvite(inv.id)}
                          style={{ font: 'inherit', fontSize: 11, color: inkSoft, padding: '4px 6px', borderRadius: 8, background: 'none', border: `1px dashed ${line}`, cursor: 'pointer' }}
                        >
                          met {/* i18n-ignore: dev build only */}
                        </button>
                      )}
                    </span>
                  ) : (
                    <Mono>{t('invites_ended')}</Mono>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function rank(inv: PlaceInvite, out: boolean, now: number): number {
  if (out && inv.metAt && !inv.rewardedAt) return 2
  return isInviteOpen(inv, now) ? 1 : 0
}
