import { useMemo, useState } from 'react'
import { useProfile } from '@/contexts/ProfileContext'
import { useLocale } from '@/contexts/LocaleContext'
import { SINGAPORE_POIS } from '@/data/singapore-pois'
import { LORE_STORIES } from '@/data/lore'
import { isLoreCategory } from '@/lib/profile'
import { CategoryBadge } from '@/components/UI/Icons'
import { Mono, SectionTitle } from '@/components/UI/Journal'
import { paperCardStyle } from '@/lib/paper'
import { ink, inkSoft, line } from '@/lib/theme'

const LORE_POIS = SINGAPORE_POIS.filter((p) => isLoreCategory(p.category))
const POI_BY_ID = new Map(SINGAPORE_POIS.map((p) => [p.id, p]))

// The lore cards that Lost Lore searches brought home. A card holds the story
// of its landmark, and a link to read more.
export function LoreSection() {
  const { profile } = useProfile()
  const { t, locale } = useLocale()
  const [open, setOpen] = useState<string | null>(null)

  const cards = useMemo(
    () => [...profile.loreCards].sort((a, b) => new Date(b.foundAt).getTime() - new Date(a.foundAt).getTime()),
    [profile.loreCards],
  )

  return (
    <section data-testid="lore-section">
      <SectionTitle note={`${cards.length} / ${LORE_POIS.length}`}>{t('lore_section_title')}</SectionTitle>
      {cards.length === 0 ? (
        <div style={{ border: `1.5px dashed ${line}`, borderRadius: 6, padding: '16px 18px', fontSize: 13, lineHeight: 1.5, color: inkSoft, textAlign: 'center' }}>
          {t('lore_section_empty')}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {cards.map((card) => {
            const poi = POI_BY_ID.get(card.poiId)
            const isOpen = open === card.poiId
            const found = new Date(card.foundAt).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
            return (
              <div key={card.poiId} data-testid="lore-card" style={{ ...paperCardStyle, padding: 0 }}>
                <button
                  onClick={() => setOpen(isOpen ? null : card.poiId)}
                  aria-expanded={isOpen}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 56, padding: '10px 12px',
                    background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
                  }}
                >
                  <CategoryBadge category={card.poiCategory} size={36} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 500, lineHeight: '20px', color: ink }}>{card.poiName}</div>
                    <Mono style={{ display: 'block', marginTop: 1 }}>{t('lore_found_on', { date: found })}</Mono>
                  </div>
                </button>
                {isOpen && poi && (
                  <div style={{ padding: '0 14px 12px', fontSize: 13, lineHeight: 1.55, color: inkSoft }}>
                    <span data-testid="lore-story">{LORE_STORIES[card.poiId] ?? poi.description}</span>
                    {poi.learnMoreUrl && (
                      <a
                        href={poi.learnMoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'block', marginTop: 8, color: ink, fontWeight: 500 }}
                      >
                        {t('lore_read_more')}
                      </a>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
