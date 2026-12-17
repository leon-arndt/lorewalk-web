import { motion } from 'motion/react'
import { useLocale } from '@/contexts/LocaleContext'
import { EmojiSprite } from '@/components/UI/EmojiSprite'
import { InkButton, NoteCard } from '@/components/UI/Journal'
import { popSpring } from '@/lib/motion'
import { LORE_UNLOCK_POWER } from '@/lib/guide'
import { ink, inkSoft, paperLight } from '@/lib/theme'
import type { Translations } from '@/i18n/types'
import type { GuideStep, PlayerProfile } from '@/types'

type Card = { sprite: string; emoji: string; title: keyof Translations; body: keyof Translations }

const CARDS: Record<Exclude<GuideStep, 'done'>, Card> = {
  egg: { sprite: 'item_egg', emoji: '🥚', title: 'guide_egg_title', body: 'guide_egg_body' },
  food: { sprite: 'food_kaya_toast', emoji: '🍞', title: 'guide_food_title', body: 'guide_food_body' },
  places: { sprite: 'item_pin', emoji: '📍', title: 'guide_places_title', body: 'guide_places_body' },
  lore: { sprite: 'item_lore', emoji: '📜', title: 'guide_lore_title', body: 'guide_lore_body' },
  shop: { sprite: 'item_coins_stack', emoji: '🪙', title: 'guide_shop_title', body: 'guide_shop_body' },
}

// One short note of the first steps guide, taped over the map. It says what
// just opened and what to do with it. The next stop bar below it points the way.
export function GuideCard({ profile, onClose }: { profile: PlayerProfile; onClose: () => void }) {
  const { t } = useLocale()
  const step = profile.guide.step
  if (step === 'done') return null
  const card = CARDS[step]
  const steps = profile.eggs[0]?.stepsRequired ?? 100

  return (
    <motion.div
      key={step}
      data-testid="guide-card"
      data-guide-step={step}
      initial={{ scale: 0.9, y: 12, opacity: 0 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      transition={popSpring}
    >
      <NoteCard taped tilt={-1} style={{ background: paperLight, padding: '14px 14px 12px' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <EmojiSprite id={card.sprite} emoji={card.emoji} size={48} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 600, lineHeight: '20px', color: ink }}>{t(card.title)}</div>
            <div style={{ marginTop: 2, fontSize: 13, lineHeight: '19px', color: inkSoft }}>
              {t(card.body, { steps: steps.toLocaleString(), power: LORE_UNLOCK_POWER })}
            </div>
          </div>
        </div>
        <InkButton onClick={onClose} style={{ width: '100%', minHeight: 44, marginTop: 10, fontSize: 15 }}>
          {t('guide_got_it')}
        </InkButton>
      </NoteCard>
    </motion.div>
  )
}
