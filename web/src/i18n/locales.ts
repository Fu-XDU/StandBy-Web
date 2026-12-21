/** 新增语言时：在 LOCALES 登记一项，并补一份 messages。 */

export const DEFAULT_LOCALE = 'en' as const

export type LocaleId = 'en' | 'zh-CN' | 'zh-TW' | 'ja'

export interface LocaleDef {
  id: LocaleId
  /** 语言自称，设置页里按这个显示 */
  nativeName: string
  htmlLang: string
  /** 和风天气 lang 参数 */
  qweatherLang: string
  /** BCP 47 别名，匹配时忽略大小写 */
  aliases: readonly string[]
}

export const LOCALES: readonly LocaleDef[] = [
  {
    id: 'en',
    nativeName: 'English',
    htmlLang: 'en',
    qweatherLang: 'en',
    aliases: ['en'],
  },
  {
    id: 'zh-CN',
    nativeName: '简体中文',
    htmlLang: 'zh-CN',
    qweatherLang: 'zh',
    aliases: ['zh', 'zh-CN', 'zh-SG', 'zh-Hans', 'zh-Hans-CN', 'zh-Hans-SG'],
  },
  {
    id: 'zh-TW',
    nativeName: '繁體中文',
    htmlLang: 'zh-TW',
    qweatherLang: 'zh-hant',
    aliases: ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-Hant-TW', 'zh-Hant-HK', 'zh-Hant-MO'],
  },
  {
    id: 'ja',
    nativeName: '日本語',
    htmlLang: 'ja',
    qweatherLang: 'ja',
    aliases: ['ja', 'ja-JP'],
  },
]

export const LOCALE_IDS: readonly LocaleId[] = LOCALES.map((item) => item.id)

const LOCALE_BY_ID = Object.fromEntries(LOCALES.map((item) => [item.id, item])) as Record<LocaleId, LocaleDef>

export function isLocaleId(value: string): value is LocaleId {
  return value in LOCALE_BY_ID
}

export function localeDef(id: LocaleId): LocaleDef {
  return LOCALE_BY_ID[id]
}

const TRADITIONAL_REGIONS = new Set(['tw', 'hk', 'mo'])

/**
 * 把浏览器语言标签收成已支持的 locale。
 * 先精确匹配别名，再按语言/文字/地区回退；对不上返回 null。
 */
export function matchLocale(tag: string): LocaleId | null {
  const normalized = tag.trim().replace(/_/g, '-')
  if (!normalized) return null
  const lower = normalized.toLowerCase()

  for (const locale of LOCALES) {
    if (locale.id.toLowerCase() === lower) return locale.id
    if (locale.aliases.some((alias) => alias.toLowerCase() === lower)) return locale.id
  }

  const parts = lower.split('-').filter(Boolean)
  const language = parts[0]
  if (!language) return null

  if (language === 'zh') {
    const script = parts.find((part) => part === 'hans' || part === 'hant')
    const region = parts.find((part) => part.length === 2 && part !== 'zh')
    if (script === 'hant' || (region != null && TRADITIONAL_REGIONS.has(region))) return 'zh-TW'
    return 'zh-CN'
  }

  for (const locale of LOCALES) {
    if (locale.id.toLowerCase() === language) return locale.id
    if (locale.aliases.some((alias) => alias.toLowerCase() === language)) return locale.id
  }

  return null
}

/** 按 navigator.languages 顺序取第一个已支持的语言；都不支持则用英语。 */
export function resolveLocale(candidates: readonly string[]): LocaleId {
  for (const tag of candidates) {
    const matched = matchLocale(tag)
    if (matched) return matched
  }
  return DEFAULT_LOCALE
}

export function browserLanguageTags(): string[] {
  if (typeof navigator === 'undefined') return []
  const tags = [...(navigator.languages ?? [])]
  if (navigator.language) tags.push(navigator.language)
  return tags
}
