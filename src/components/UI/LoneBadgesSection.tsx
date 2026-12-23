import { useProfile } from '@/contexts/ProfileContext'
import { useLocale } from '@/contexts/LocaleContext'
import { LONE_BADGE_KEYS } from '@/data/loneBadges'
import { localDateKey } from '@/lib/profile'
import { Mono, SectionTitle, Stamp } from '@/components/UI/Journal'
import { paperCardStyle } from '@/lib/paper'
import { ink, inkSoft, line } from '@/lib/theme'

// The Lone badges: a solo Weekly Walk earns the badge of its month. One page
// of 12 months for each year with a badge, and always the current year.
export function LoneBadgesSection() {
  const { profile } = useProfile()
  const { t, locale } = useLocale()
  const thisYear = localDateKey(new Date()).slice(0, 4)
  const earned = new Set(profile.loneBadges)
  const years = [...new Set([thisYear, ...profile.loneBadges.map((m) => m.slice(0, 4))])].sort().reverse()

  return (
    <section data-testid="lone-badges">
      <SectionTitle note={t('lone_badges_note', { n: profile.loneBadges.length })}>{t('lone_badges_title')}</SectionTitle>
      <Mono style={{ display: 'block', fontSize: 12, lineHeight: '18px', color: inkSoft, marginBottom: 10 }}>{t('lone_badges_hint')}</Mono>
      {years.map((year) => (
        <div key={year} style={{ marginBottom: 12 }}>
          {years.length > 1 && <Mono style={{ display: 'block', marginBottom: 6 }}>{year}</Mono>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {LONE_BADGE_KEYS.map((key, i) => {
              const month = `${year}-${String(i + 1).padStart(2, '0')}`
              const has = earned.has(month)
              const label = new Date(Number(year), i, 1).toLocaleDateString(locale, { month: 'short' }).replace(/\.$/, '')
              return (
                <div
                  key={month}
                  data-testid={`lone-badge-${month}`}
                  data-earned={has}
                  style={{
                    ...paperCardStyle, minHeight: 84, padding: '8px 6px',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
                    ...(!has && { background: 'transparent', border: `1.5px dashed ${line}` }),
                  }}
                >
                  <Mono style={{ color: has ? ink : inkSoft }}>{label}</Mono>
                  {has
                    ? <Stamp tilt={i % 2 ? -5 : 5} style={{ maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{t(key)}</Stamp>
                    : <span style={{ fontSize: 12, lineHeight: '16px', color: inkSoft, textAlign: 'center', overflowWrap: 'anywhere' }}>{t(key)}</span>}
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </section>
  )
}
