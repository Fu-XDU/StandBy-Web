import { computed, ref, watch } from 'vue'
import {
  DEFAULT_LOCALE,
  LOCALES,
  browserLanguageTags,
  isLocaleId,
  localeDef,
  resolveLocale,
  type LocaleId,
} from './locales'
import { MESSAGES, type Messages } from './messages'

export type { LocaleId, Messages }
export { DEFAULT_LOCALE, LOCALES, matchLocale, resolveLocale } from './locales'

const STORAGE_KEY = 'standby_locale'
const AUTO = 'auto'

export type LocalePreference = LocaleId | typeof AUTO

function readPreference(): LocalePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === AUTO) return AUTO
    if (raw && isLocaleId(raw)) return raw
  } catch {
    // 读不到本地存储时按浏览器语言走。
  }
  return AUTO
}

function detectBrowserLocale(): LocaleId {
  return resolveLocale(browserLanguageTags())
}

function applyHtmlLang(id: LocaleId) {
  if (typeof document === 'undefined') return
  document.documentElement.lang = localeDef(id).htmlLang
}

const preference = ref<LocalePreference>(typeof localStorage === 'undefined' ? AUTO : readPreference())
const locale = ref<LocaleId>(preference.value === AUTO ? detectBrowserLocale() : preference.value)

applyHtmlLang(locale.value)

watch(preference, (value) => {
  locale.value = value === AUTO ? detectBrowserLocale() : value
  try {
    localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // 写不进去时只在当前页面生效。
  }
}, { flush: 'sync' })

watch(locale, (id) => {
  applyHtmlLang(id)
}, { flush: 'sync' })

if (typeof window !== 'undefined') {
  window.addEventListener('languagechange', () => {
    if (preference.value === AUTO) locale.value = detectBrowserLocale()
  })
}

type PathValue<T, P extends string> = P extends `${infer K}.${infer Rest}`
  ? K extends keyof T
    ? PathValue<T[K], Rest>
    : never
  : P extends keyof T
    ? T[P]
    : never

type MessageKey = {
  [K in keyof Messages]: Messages[K] extends string
    ? K & string
    : Messages[K] extends readonly string[]
      ? never
      : Messages[K] extends Record<string, unknown>
        ? {
            [N in keyof Messages[K]]: Messages[K][N] extends string ? `${K & string}.${N & string}` : never
          }[keyof Messages[K]]
        : never
}[keyof Messages]

function lookup(messages: Messages, key: string): unknown {
  return key.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in acc) return (acc as Record<string, unknown>)[part]
    return undefined
  }, messages)
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name]
    return value == null ? `{${name}}` : String(value)
  })
}

export function t(key: MessageKey | string, params?: Record<string, string | number>): string {
  const current = lookup(MESSAGES[locale.value], key)
  const fallback = lookup(MESSAGES[DEFAULT_LOCALE], key)
  const text = typeof current === 'string' ? current : typeof fallback === 'string' ? fallback : key
  return interpolate(text, params)
}

export function tm<T = unknown>(key: string): T {
  const current = lookup(MESSAGES[locale.value], key)
  if (current != null) return current as T
  return lookup(MESSAGES[DEFAULT_LOCALE], key) as T
}

export function setLocalePreference(value: LocalePreference) {
  preference.value = value
}

export function setLocale(id: LocaleId) {
  preference.value = id
}

export function qweatherLang(): string {
  return localeDef(locale.value).qweatherLang
}

export function qweatherConditionText(code: number): string {
  const key = `weather.conditions.${code}`
  const text = t(key)
  return text === key ? t('weather.unknown') : text
}

export function useI18n() {
  const qweather = computed(() => localeDef(locale.value).qweatherLang)
  return {
    t,
    tm,
    locale,
    preference,
    locales: LOCALES,
    qweatherLang: qweather,
    setLocalePreference,
    setLocale,
  }
}

export { locale, preference }
