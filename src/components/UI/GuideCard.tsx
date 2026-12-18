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

export type GuideCardKind = Exclude<GuideStep, 'done'> | 'feed'

const CARDS: Record<GuideCardKind, Card> = {
  egg: { sprite: 'item_egg', emoji: '🥚', title: 'guide_egg_title', body: 'guide_egg_body' },
  food: { sprite: 'food_kaya_toast', emoji: '🍞', title: 'guide_food_title', body: 'guide_food_body' },
  places: { sprite: 'item_pin', emoji: '📍', title: 'guide_places_title', body: 'guide_places_body' },
  lore: { sprite: 'item_lore', emoji: '📜', title: 'guide_lore_title', body: 'guide_lore_body' },
  shop: { sprite: 'item_coins_stack', emoji: '🪙', title: 'guide_shop_title', body: 'guide_shop_body' },
  feed: { sprite: 'food_kaya_toast', emoji: '🍞', title: 'guide_feed_title', body: 'guide_feed_body' },
}

// One short note of the first steps guide, taped over the map. It says what
// just opened and what to do with it. The next stop bar below it points the way.
// An `action` puts a second button next to "Got it".
export function GuideCard({ profile, kind, onClose, action }: {
  profile: PlayerProfile
  kind: GuideCardKind
  onClose: () => void
  action?: { label: string; onClick: () => void }
}) {
  const { t } = useLocale()
  const card = CARDS[kind]
  const steps = profile.eggs[0]?.stepsRequired ?? 100

  return (
    <motion.div
      key={kind}
      data-testid="guide-card"
      data-guide-step={kind}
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
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <InkButton variant={action ? 'paper' : 'ink'} onClick={onClose} style={{ flex: 1, minHeight: 44, fontSize: 15 }}>
            {t('guide_got_it')}
          </InkButton>
          {action && (
            <InkButton onClick={action.onClick} style={{ flex: 1, minHeight: 44, fontSize: 15 }}>
              {action.label}
            </InkButton>
          )}
        </div>
      </NoteCard>
    </motion.div>
  )
}
