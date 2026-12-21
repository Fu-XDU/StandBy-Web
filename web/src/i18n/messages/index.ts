import type { LocaleId } from '../locales'
import en, { type Messages } from './en'
import ja from './ja'
import zhCN from './zh-CN'
import zhTW from './zh-TW'

/** 新增语言时把语言包挂到这里。 */
export const MESSAGES: Record<LocaleId, Messages> = {
  en,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  ja,
}

export type { Messages }
