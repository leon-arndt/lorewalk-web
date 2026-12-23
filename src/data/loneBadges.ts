import type { Translations } from '@/i18n/types'

// A solo Weekly Walk earns the Lone badge of its month. Each calendar month
// has its own animal, an animal that lives alone. January is the Lone Wolf,
// after the saying. GameDesign.md "Weekly Walk" holds the rules.
export const LONE_BADGE_KEYS: (keyof Translations)[] = [
  'lone_badge_m01', // wolf
  'lone_badge_m02', // tiger
  'lone_badge_m03', // pangolin
  'lone_badge_m04', // leopard cat
  'lone_badge_m05', // slow loris
  'lone_badge_m06', // colugo
  'lone_badge_m07', // civet
  'lone_badge_m08', // sea eagle
  'lone_badge_m09', // heron
  'lone_badge_m10', // owl
  'lone_badge_m11', // crocodile
  'lone_badge_m12', // sea turtle
]

// "2027-02" -> the key of the Lone Tiger.
export function loneBadgeKey(month: string): keyof Translations {
  return LONE_BADGE_KEYS[Number(month.slice(5, 7)) - 1] ?? LONE_BADGE_KEYS[0]
}
