import { useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { useProfile } from '@/contexts/ProfileContext'
import { useLocale } from '@/contexts/LocaleContext'
import { useReward } from '@/contexts/RewardContext'
import { CATEGORY_LABEL } from '@/i18n/categories'
import { PASSPORT_COINS, PASSPORT_GOALS, PASSPORT_PAGES, passportPage, type PassportPage } from '@/lib/passport'
import { CategoryBadge } from '@/components/UI/Icons'
import { CloseButton, InkButton, Mono, SectionTitle, Stamp } from '@/components/UI/Journal'
import { SheetHandle } from '@/components/UI/SheetHandle'
import { sheetMaxHeight, useSheetDrag } from '@/hooks/useSheetDrag'
import { backdropIn, sheetIn } from '@/lib/motion'
import { MONO, paperCardStyle, paperSheet, SCRIM } from '@/lib/paper'
import { categoryCss, forest, ink, inkSoft, line, paperLight, paperShade, pencil, stamp } from '@/lib/theme'

// The passport: one page for each type. Each check-in stamps the page of its
// type, and a count of stamps pays out an egg and coins. lib/passport.ts holds the rules.
export function PassportSection() {
  const { profile, claimPassport } = useProfile()
  const { t } = useLocale()
  const { showReward } = useReward()
  const [open, setOpen] = useState<string | null>(null)

  const pages = PASSPORT_PAGES.map((c) => passportPage(profile, c))
  const total = pages.reduce((n, p) => n + p.stamps.length, 0)
  const openPage = pages.find((p) => p.category === open)

  function claim(page: PassportPage) {
    const goal = page.goal
    const coins = claimPassport(page.category)
    if (coins === null || goal === null) return
    showReward({
      emoji: '🏅',
      title: t('passport_title'),
      subtitle: t('passport_reward_subtitle', { category: t(CATEGORY_LABEL[page.category]), count: goal }),
      items: [{ type: 'egg' }, { type: 'coins', amount: coins }],
    })
  }

  return (
    <section data-testid="passport-section">
      <SectionTitle note={t('passport_stamps', { count: total })}>{t('passport_title')}</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {pages.map((page, i) => (
          <button
            key={page.category}
            data-testid={`passport-page-${page.category}`}
            onClick={() => setOpen(page.category)}
            style={{
              ...paperCardStyle, position: 'relative', padding: '10px 8px 8px', cursor: 'pointer', fontFamily: 'inherit',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minHeight: 112,
              ...(page.ready && { borderColor: stamp }), transform: `rotate(${i % 2 ? 0.6 : -0.6}deg)`,
            }}
          >
            <CategoryBadge category={page.category} size={34} />
            <span style={{ fontSize: 13, fontWeight: 500, color: ink, lineHeight: '16px', textAlign: 'center' }}>
              {t(CATEGORY_LABEL[page.category])}
            </span>
            <Mono>{page.goal === null ? page.stamps.length : `${page.stamps.length} / ${page.goal}`}</Mono>
            <GoalBar page={page} />
            {page.ready && (
              <Stamp tilt={-8} style={{ position: 'absolute', top: 4, right: 2, background: paperLight, fontSize: 11, padding: '1px 5px' }}>
                {t('passport_ready')}
              </Stamp>
            )}
          </button>
        ))}
      </div>

      {openPage && (
        <PassportPageSheet
          page={openPage}
          slotsFull={profile.eggs.length >= profile.maxEggSlots}
          onClaim={() => claim(openPage)}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  )
}

// Progress from the last goal to the next one.
function GoalBar({ page }: { page: PassportPage }) {
  const from = page.claimed > 0 ? PASSPORT_GOALS[page.claimed - 1] : 0
  const share = page.goal === null ? 1 : Math.min(1, (page.stamps.length - from) / (page.goal - from))
  return (
    <span aria-hidden style={{ display: 'block', width: '80%', height: 4, borderRadius: 2, background: paperShade, overflow: 'hidden' }}>
      <span style={{ display: 'block', height: '100%', width: `${Math.max(0, share) * 100}%`, background: page.ready ? stamp : forest }} />
    </span>
  )
}

function PassportPageSheet({ page, slotsFull, onClaim, onClose }: { page: PassportPage; slotsFull: boolean; onClaim: () => void; onClose: () => void }) {
  const { t, locale } = useLocale()
  const { sheet, handle, expanded } = useSheetDrag(onClose)
  const wash = categoryCss(page.category)
  const stamps = [...page.stamps].reverse()

  return createPortal(
    <motion.div {...backdropIn(SCRIM)} onClick={onClose} data-sfx="close"
      style={{ position: 'fixed', inset: 0, zIndex: 75, display: 'flex', alignItems: 'flex-end' }}
    >
      <motion.div {...sheetIn} {...sheet} data-testid="passport-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%', ...sheetMaxHeight(expanded, '90vh'), ...paperSheet,
          borderRadius: '10px 10px 0 0', display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}
      >
        <SheetHandle handle={handle} color={line} style={{ padding: '10px 0 8px' }} />

        <div style={{ flexShrink: 0, margin: '0 20px', padding: '6px 0 12px', borderBottom: `1px solid ${line}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CategoryBadge category={page.category} size={36} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 19, fontWeight: 500, lineHeight: '26px', color: ink }}>{t(CATEGORY_LABEL[page.category])}</div>
              <Mono>{t('passport_stamps', { count: page.stamps.length })}</Mono>
            </div>
            <CloseButton onClick={onClose} style={{ marginRight: -8 }} />
          </div>

          {/* The goals of the page: a filled mark paid out, an outlined red mark waits for the claim. */}
          <div style={{ display: 'flex', justifyContent: 'space-between', margin: '14px 4px 12px' }}>
            {PASSPORT_GOALS.map((goal, i) => {
              const paid = i < page.claimed
              const reached = page.stamps.length >= goal
              return (
                <span key={goal} data-testid="passport-goal" data-paid={paid || undefined} style={{
                  width: 44, height: 44, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: MONO, fontSize: 13, fontWeight: 600, transform: `rotate(${i % 2 ? 8 : -8}deg)`,
                  border: `2px ${reached ? 'solid' : 'dashed'} ${reached ? stamp : pencil}`,
                  background: paid ? stamp : 'transparent', color: paid ? paperLight : reached ? stamp : inkSoft,
                }}>
                  {goal}
                </span>
              )
            })}
          </div>

          {page.ready ? (
            <>
              <InkButton data-testid="passport-claim" onClick={onClaim} disabled={slotsFull} style={{ width: '100%' }}>
                {t('passport_claim', { coins: PASSPORT_COINS[page.claimed] })}
              </InkButton>
              {slotsFull && <Mono style={{ display: 'block', marginTop: 6, textAlign: 'center' }}>{t('passport_slots_full')}</Mono>}
            </>
          ) : (
            <Mono style={{ display: 'block', textAlign: 'center' }}>
              {page.goal === null ? t('passport_complete') : t('passport_next', { goal: page.goal })}
            </Mono>
          )}
        </div>

        <div style={{ overflowY: 'auto', padding: '14px 20px calc(28px + env(safe-area-inset-bottom))' }}>
          {stamps.length === 0 ? (
            <div style={{ border: `1.5px dashed ${pencil}`, borderRadius: 6, padding: '16px 18px', fontSize: 13, lineHeight: 1.5, color: inkSoft, textAlign: 'center' }}>
              {t('passport_empty_page')}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
              {stamps.map((v, i) => (
                <div key={v.poiId} data-testid="passport-stamp" style={{
                  padding: 6, border: `1.5px dashed ${wash}`, borderRadius: 4, background: `${wash}14`,
                  transform: `rotate(${(i % 3) - 1}deg)`, minHeight: 86,
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, textAlign: 'center',
                }}>
                  <span style={{
                    fontSize: 12, fontWeight: 600, lineHeight: '15px', color: ink,
                    display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                  }}>
                    {v.poiName}
                  </span>
                  <span style={{ fontFamily: MONO, fontSize: 11, color: stamp, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                    {new Date(v.visitedAt).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  )
}
