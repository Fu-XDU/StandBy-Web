import { computed } from 'vue'
import enLocale from 'element-plus/es/locale/lang/en'
import jaLocale from 'element-plus/es/locale/lang/ja'
import zhCnLocale from 'element-plus/es/locale/lang/zh-cn'
import zhTwLocale from 'element-plus/es/locale/lang/zh-tw'
import { locale } from './index'
import type { LocaleId } from './locales'

const ELEMENT_LOCALES = {
  en: enLocale,
  'zh-CN': zhCnLocale,
  'zh-TW': zhTwLocale,
  ja: jaLocale,
} as const

export function useElementPlusLocale() {
  return computed(() => ELEMENT_LOCALES[locale.value as LocaleId])
}
