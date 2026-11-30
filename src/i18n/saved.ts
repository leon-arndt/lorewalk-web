import type { Translations } from '@/i18n/types'
import { en } from '@/i18n/en'
import { zh } from '@/i18n/zh'
import { ms } from '@/i18n/ms'
import { ta } from '@/i18n/ta'
import { de } from '@/i18n/de'
import { ja } from '@/i18n/ja'
import { ko } from '@/i18n/ko'
import { id } from '@/i18n/id'

const dictionaries: Record<string, Translations> = { en, zh, ms, ta, de, ja, ko, id }

// The dictionary of the saved language, for code outside LocaleProvider, such
// as the error screen that shows when the app itself fails to start. It reads
// the same storage key as LocaleContext.
export function savedTranslations(): Translations {
  try {
    const saved = localStorage.getItem('lorewalk_locale')
    if (saved && saved in dictionaries) return dictionaries[saved]
  } catch {
    // storage can be blocked
  }
  return en
}
