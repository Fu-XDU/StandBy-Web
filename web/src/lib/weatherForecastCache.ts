/** 已选城市的预报缓存。只留在本机，不进入远程同步。 */

export const WEATHER_FORECAST_CACHE_KEY = 'weatherForecastCache'

/** 单项过期时间。日出日落、月相另外在城市当地日期变化时失效。 */
export const FORECAST_TTL_MS = {
  hourly: 60 * 60 * 1000,
  daily: 60 * 60 * 1000,
  minutely: 5 * 60 * 1000,
  air: 60 * 60 * 1000,
  sun: 24 * 60 * 60 * 1000,
  moon: 24 * 60 * 60 * 1000,
} as const

export const FORECAST_KINDS = ['hourly', 'daily', 'minutely', 'air', 'sun', 'moon'] as const

export type ForecastKind = (typeof FORECAST_KINDS)[number]

/** 请求失败后多久再试。不写入本地，避免把错误当成一份有效预报。 */
export const FORECAST_RETRY_MS = 60 * 1000

export interface ForecastCacheEntry<T = unknown> {
  fetchedAt: number
  data: T
  /** 日出日落、月相请求用的 yyyyMMdd */
  date?: string
}

export interface StoredForecastCache {
  v: 1
  cityId: string
  /** 拉取预报时用的和风 lang。旧缓存没有该字段时按 zh 处理。 */
  lang?: string
  hourly?: ForecastCacheEntry
  daily?: ForecastCacheEntry
  minutely?: ForecastCacheEntry
  air?: ForecastCacheEntry
  sun?: ForecastCacheEntry
  moon?: ForecastCacheEntry
}

const DATED_KINDS = new Set<ForecastKind>(['sun', 'moon'])

export function isDatedForecast(kind: ForecastKind): boolean {
  return DATED_KINDS.has(kind)
}

export function isForecastFresh(
  entry: ForecastCacheEntry | undefined,
  kind: ForecastKind,
  now: number,
  queryDate?: string,
): boolean {
  if (!entry || !Number.isFinite(entry.fetchedAt)) return false
  if (now - entry.fetchedAt >= FORECAST_TTL_MS[kind]) return false
  if (isDatedForecast(kind) && entry.date !== queryDate) return false
  return true
}

/**
 * 距离下一次需要请求的时间。
 * 还有未过期的项时，等到其中最早过期的那一项；失败重试未到点则等到重试时间。
 * 没有可请求的项时返回 null。
 */
export function forecastRefreshDelay(
  cache: StoredForecastCache | null,
  now: number,
  date: string,
  pending?: {
    kinds?: Iterable<ForecastKind>
    blocked?: Iterable<ForecastKind>
    retryAt?: Partial<Record<ForecastKind, number>>
  },
): number | null {
  const kinds = pending?.kinds ? Array.from(pending.kinds) : FORECAST_KINDS
  const blocked = new Set(pending?.blocked ?? [])
  let soonest = Infinity
  let tracked = false
  for (const kind of kinds) {
    if (blocked.has(kind)) continue
    tracked = true
    const entry = cache?.[kind]
    const queryDate = isDatedForecast(kind) ? date : undefined
    if (entry && isForecastFresh(entry, kind, now, queryDate)) {
      soonest = Math.min(soonest, entry.fetchedAt + FORECAST_TTL_MS[kind] - now)
      continue
    }
    const retryAt = pending?.retryAt?.[kind]
    soonest = Math.min(soonest, retryAt == null ? 0 : Math.max(0, retryAt - now))
  }
  if (!tracked || !Number.isFinite(soonest)) return null
  return soonest
}

/** 城市当地的 yyyyMMdd。优先用 IANA 时区，无效时用 utcOffset。 */
export function cityLocalDate(city: { tz?: string; utcOffset?: string }, now = new Date()): string {
  const timeZone = city.tz?.trim()
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(now)
      const year = parts.find((part) => part.type === 'year')?.value
      const month = parts.find((part) => part.type === 'month')?.value
      const day = parts.find((part) => part.type === 'day')?.value
      if (year && month && day) return `${year}${month}${day}`
    } catch {
      // 时区名无效时改用偏移。
    }
  }
  const shifted = new Date(now.getTime() + utcOffsetMinutes(city.utcOffset) * 60_000)
  const year = shifted.getUTCFullYear()
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const day = String(shifted.getUTCDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

function utcOffsetMinutes(value: string | undefined): number {
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(value?.trim() ?? '')
  if (!match) return 0
  const sign = match[1] === '-' ? -1 : 1
  return sign * (Number(match[2]) * 60 + Number(match[3]))
}

export function parseForecastCache(raw: unknown): StoredForecastCache | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Partial<StoredForecastCache>
  if (record.v !== 1 || typeof record.cityId !== 'string' || !record.cityId) return null
  const cache: StoredForecastCache = { v: 1, cityId: record.cityId }
  if (typeof record.lang === 'string' && record.lang) cache.lang = record.lang
  for (const kind of FORECAST_KINDS) {
    const entry = parseEntry(record[kind], isDatedForecast(kind))
    if (entry) cache[kind] = entry
  }
  return cache
}

function parseEntry(value: unknown, requireDate: boolean): ForecastCacheEntry | undefined {
  if (!value || typeof value !== 'object') return undefined
  const entry = value as Partial<ForecastCacheEntry>
  if (typeof entry.fetchedAt !== 'number' || !Number.isFinite(entry.fetchedAt)) return undefined
  if (!entry.data || typeof entry.data !== 'object') return undefined
  if (requireDate && (typeof entry.date !== 'string' || !/^\d{8}$/.test(entry.date))) return undefined
  return {
    fetchedAt: entry.fetchedAt,
    data: entry.data,
    date: typeof entry.date === 'string' ? entry.date : undefined,
  }
}
