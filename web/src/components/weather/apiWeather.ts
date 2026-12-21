import { cityLocalDate, type StoredForecastCache } from '../../lib/weatherForecastCache'
import { POLLUTANT_OPTIONS, weatherTodFor } from './params'
import { QWEATHER_BY_CODE } from './qweather'
import { qweatherConditionText, t } from '../../i18n'

/**
 * 把已缓存的和风预报收成开发面板能直接写入的字段。
 * 逐小时预报代表当前天气；没有逐小时时，用当天的每日预报补天气码、风、气温和云量。
 * 夜间图标码（150、350 等）先折回白天码，昼夜仍由时刻和日出日落决定。
 */
export interface ApiWeatherPatch {
  code?: number
  /** 逐小时或每日预报里的云量百分比。没有该字段时不覆盖面板。 */
  cloudPct?: number
  windSpeed?: number
  wind360?: number
  temp?: number
  humidity?: number
  pop?: number
  precip?: number
  aqi?: number
  pollutant?: string
  /** 城市当地时刻，小时 */
  timeH: number
  sunriseH?: number
  sunsetH?: number
  moonriseH?: number
  moonsetH?: number
  /** 0 新月，0.5 满月 */
  moonPhase?: number
  /** 照明度百分比。仅在有月相数值时有意义，缺测为 null */
  moonIllumination?: number | null
  summary: string
}

/** 和风夜间图标 → 白天天气码。画面场景表只收白天码。 */
const NIGHT_TO_DAY: Record<number, number> = {
  150: 100,
  151: 101,
  152: 102,
  153: 103,
  154: 104,
  350: 300,
  351: 301,
  456: 406,
  457: 407,
}

const POLLUTANT_ALIAS: Record<string, string> = {
  pm2p5: 'pm2p5',
  'pm2.5': 'pm2p5',
  pm25: 'pm2p5',
  pm10: 'pm10',
  o3: 'o3',
  ozone: 'o3',
  no2: 'no2',
  so2: 'so2',
  co: 'co',
}

const KNOWN_POLLUTANTS = new Set(POLLUTANT_OPTIONS.map((item) => item.code))

interface Loose {
  [key: string]: unknown
}

export function readApiWeather(
  cache: StoredForecastCache,
  city: { tz?: string; utcOffset?: string },
  now = new Date(),
): ApiWeatherPatch | null {
  const timeH = cityLocalHour(city, now)
  const hourly = pickTimed(readList(cache.hourly?.data, 'hourly'), now.getTime())
  const daily = pickDaily(cache.daily?.data, city, now)
  const sun = readRecord(cache.sun?.data)
  const moon = readRecord(cache.moon?.data)

  const sunriseH = readClock(sun?.sunrise, 0, 12) ?? readClock(daily?.sunrise, 0, 12)
  const sunsetH = readClock(sun?.sunset, 12, 24) ?? readClock(daily?.sunset, 12, 24)
  const tod = weatherTodFor(timeH, sunriseH ?? 6, sunsetH ?? 18)

  const hourlyCode = normalizeCode(hourly?.icon)
  const dailyCode = daily
    ? normalizeCode(tod === 'night' ? daily.iconNight : daily.iconDay)
    : null
  const code = hourlyCode ?? dailyCode ?? undefined

  const cloudPct = readBounded(hourly?.cloud, 0, 100) ?? readBounded(daily?.cloud, 0, 100) ?? undefined
  const wind = hourly ?? dailyWind(daily, tod)
  const windSpeed = readBounded(wind?.windSpeed, 0, 60, 1) ?? undefined
  const wind360 = readBounded(wind?.wind360, 0, 360) ?? undefined
  const temp =
    readBounded(hourly?.temp, -30, 50, 1) ??
    (daily ? estimateDailyTemp(daily, tod) : null) ??
    undefined
  const humidity = readBounded(hourly?.humidity ?? daily?.humidity, 0, 100) ?? undefined
  const pop = readBounded(hourly?.pop, 0, 100) ?? undefined
  const precip = readBounded(hourly?.precip ?? daily?.precip, 0, 20, 1) ?? undefined

  const air = readAir(cache.air?.data)
  const moonriseH = readClock(moon?.moonrise, 0, 24) ?? readClock(daily?.moonrise, 0, 24)
  const moonsetH = readClock(moon?.moonset, 0, 24) ?? readClock(daily?.moonset, 0, 24)
  const moonReading = readMoon(moon, daily, now.getTime())
  const moonPhase = moonReading?.phase
  const moonIllumination = moonReading ? moonReading.illumination : undefined

  const meaningful =
    code != null ||
    cloudPct != null ||
    windSpeed != null ||
    wind360 != null ||
    temp != null ||
    humidity != null ||
    pop != null ||
    precip != null ||
    air != null ||
    sunriseH != null ||
    sunsetH != null ||
    moonriseH != null ||
    moonsetH != null ||
    moonPhase != null
  if (!meaningful) return null

  return {
    code,
    cloudPct,
    windSpeed,
    wind360,
    temp,
    humidity,
    pop,
    precip,
    aqi: air?.aqi,
    pollutant: air?.pollutant ?? undefined,
    timeH,
    sunriseH: sunriseH ?? undefined,
    sunsetH: sunsetH ?? undefined,
    moonriseH: moonriseH ?? undefined,
    moonsetH: moonsetH ?? undefined,
    moonPhase: moonPhase ?? undefined,
    moonIllumination: moonPhase == null ? undefined : (moonIllumination ?? null),
    summary: summaryOf(code, temp, air?.aqi ?? null, sunriseH != null || sunsetH != null, moonPhase != null),
  }
}

function summaryOf(
  code: number | undefined,
  temp: number | undefined,
  aqi: number | null,
  hasSun: boolean,
  hasMoon: boolean,
): string {
  const parts: string[] = []
  if (code != null) parts.push(qweatherConditionText(code) || t('weather.generic'))
  if (temp != null) parts.push(`${Math.round(temp)}℃`)
  if (!parts.length && aqi != null) parts.push(`AQI ${Math.round(aqi)}`)
  if (!parts.length && hasSun) parts.push(t('weather.sunriseSunset'))
  if (!parts.length && hasMoon) parts.push(t('weather.moonPhase'))
  return parts.join(' · ') || t('weather.forecast')
}

/**
 * 和风月相图标 800–807。数值优先；没有 0～1 的 value 时，用图标或每日预报里的月相名称。
 * 位置取每一档的中间，好落到 28 张贴图里对应的那一张。
 */
const MOON_ICON_PHASE: Record<string, number> = {
  '800': 0,
  '801': 0.125,
  '802': 0.25,
  '803': 0.375,
  '804': 0.5,
  '805': 0.625,
  '806': 0.75,
  '807': 0.875,
}

const MOON_NAME_PHASE: Record<string, number> = {
  新月: 0,
  娥眉月: 0.125,
  峨眉月: 0.125,
  上弦月: 0.25,
  盈凸月: 0.375,
  满月: 0.5,
  滿月: 0.5,
  亏凸月: 0.625,
  虧凸月: 0.625,
  下弦月: 0.75,
  残月: 0.875,
  殘月: 0.875,
  'New Moon': 0,
  'Waxing Crescent': 0.125,
  'First Quarter': 0.25,
  'Waxing Gibbous': 0.375,
  'Full Moon': 0.5,
  'Waning Gibbous': 0.625,
  'Last Quarter': 0.75,
  'Waning Crescent': 0.875,
  三日月: 0.125,
  上弦の月: 0.25,
  満月: 0.5,
  下弦の月: 0.75,
}

function readMoon(
  moon: Loose | null,
  daily: Loose | null,
  now: number,
): { phase: number; illumination: number | null } | null {
  const phases = readPhaseList(moon)
  const withValue = phases.filter((item) => readUnit(item.value) != null)
  const chosen = pickTimed(withValue, now) ?? withValue[0] ?? pickTimed(phases, now)
  const precise = readUnit(chosen?.value)
  if (precise != null) {
    return { phase: precise, illumination: readBounded(chosen?.illumination, 0, 100) }
  }
  const coarse = phaseFromIcon(chosen?.icon) ?? phaseFromIcon(daily?.moonPhaseIcon) ?? phaseFromName(daily?.moonPhase)
  if (coarse == null) return null
  return { phase: coarse, illumination: null }
}

function readPhaseList(moon: Loose | null): Loose[] {
  const list = moon?.moonPhase
  if (Array.isArray(list)) {
    return list.filter((item): item is Loose => !!item && typeof item === 'object' && !Array.isArray(item))
  }
  if (list && typeof list === 'object') return [list as Loose]
  return []
}

function phaseFromIcon(value: unknown): number | null {
  const code = typeof value === 'number' && Number.isInteger(value) ? String(value) : typeof value === 'string' ? value.trim() : ''
  return MOON_ICON_PHASE[code] ?? null
}

function phaseFromName(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const name = value.trim()
  return MOON_NAME_PHASE[name] ?? MOON_NAME_PHASE[name.replace(/\b\w/g, (ch) => ch.toUpperCase())] ?? null
}

function dailyWind(daily: Loose | null, tod: 'day' | 'night'): Loose | null {
  if (!daily) return null
  if (tod === 'night') {
    return { windSpeed: daily.windSpeedNight, wind360: daily.wind360Night }
  }
  return { windSpeed: daily.windSpeedDay, wind360: daily.wind360Day }
}

/** 白天偏最高温，夜晚用最低温。逐小时气温优先，这里只补缺。 */
function estimateDailyTemp(daily: Loose, tod: 'day' | 'night'): number | null {
  const min = readBounded(daily.tempMin, -30, 50, 1)
  const max = readBounded(daily.tempMax, -30, 50, 1)
  if (min == null && max == null) return null
  if (min == null) return max
  if (max == null) return min
  if (tod === 'night') return min
  return Math.round((min * 0.35 + max * 0.65) * 10) / 10
}

function normalizeCode(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  if (!Number.isInteger(n)) return null
  const code = NIGHT_TO_DAY[n] ?? n
  return QWEATHER_BY_CODE[code] ? code : null
}

function readAir(data: unknown): { aqi: number; pollutant: string | null } | null {
  const indexes = readList(data, 'indexes')
    .map((item) => ({ item, aqi: readBounded(item.aqi, 0, 500) }))
    .filter((item): item is { item: Loose; aqi: number } => item.aqi != null)
  if (!indexes.length) return null
  const chosen =
    findIndex(indexes, ['cn-mee', 'qaqi']) ??
    indexes.find((item) => typeof item.item.category === 'string' && /优|良|污染/.test(item.item.category)) ??
    findIndex(indexes, ['us-epa']) ??
    indexes[0]
  if (!chosen) return null
  const primary = readRecord(chosen.item.primaryPollutant)
  const pollutant = normalizePollutant(primary?.code)
  return { aqi: chosen.aqi, pollutant }
}

function findIndex(
  indexes: { item: Loose; aqi: number }[],
  codes: string[],
): { item: Loose; aqi: number } | undefined {
  for (const code of codes) {
    const found = indexes.find((item) => String(item.item.code ?? '').toLowerCase() === code)
    if (found) return found
  }
  return undefined
}

function normalizePollutant(code: unknown): string | null {
  if (typeof code !== 'string') return null
  const mapped = POLLUTANT_ALIAS[code.trim().toLowerCase().replace(/\s+/g, '')]
  return mapped && KNOWN_POLLUTANTS.has(mapped) ? mapped : null
}

function pickDaily(data: unknown, city: { tz?: string; utcOffset?: string }, now: Date): Loose | null {
  const days = readList(data, 'daily')
  if (!days.length) return null
  const today = cityLocalDate(city, now)
  return days.find((item) => String(item.fxDate ?? '').replace(/-/g, '') === today) ?? days[0] ?? null
}

function pickTimed(items: Loose[], now: number): Loose | null {
  let current: Loose | null = null
  let currentAt = -Infinity
  let earliest: Loose | null = null
  let earliestAt = Infinity
  for (const item of items) {
    if (typeof item.fxTime !== 'string') continue
    const at = Date.parse(item.fxTime)
    if (!Number.isFinite(at)) continue
    if (at < earliestAt) {
      earliest = item
      earliestAt = at
    }
    if (at <= now && at >= currentAt) {
      current = item
      currentAt = at
    }
  }
  return current ?? earliest
}

function readList(data: unknown, key: string): Loose[] {
  const root = readRecord(data)
  const list = root?.[key]
  if (!Array.isArray(list)) return []
  return list.filter((item): item is Loose => !!item && typeof item === 'object' && !Array.isArray(item))
}

function readRecord(value: unknown): Loose | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Loose
}

function readBounded(value: unknown, min: number, max: number, digits = 0): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  if (!Number.isFinite(n)) return null
  const clamped = Math.min(max, Math.max(min, n))
  const factor = 10 ** digits
  return Math.round(clamped * factor) / factor
}

/** 月相数值必须落在 0..1，超出则视为缺测。 */
function readUnit(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  if (!Number.isFinite(n) || n < 0 || n > 1) return null
  return n
}

/**
 * 和风时间有两种：每日预报的 `HH:mm`，以及天文接口的当地时区 ISO。
 * 两种都直接取钟面小时，不换算到浏览器时区。超出滑杆范围（如极昼）则忽略。
 */
function readClock(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'string') return null
  const matched = /T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value) ?? /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim())
  if (!matched) return null
  const hour = Number(matched[1])
  const minute = Number(matched[2])
  const second = matched[3] ? Number(matched[3]) : 0
  if (hour > 24 || minute > 59 || second > 59) return null
  const clock = hour + minute / 60 + second / 3600
  if (clock < min || clock > max) return null
  return clock
}

/** 城市当地钟面小时。时区名无效时用 utcOffset。 */
export function cityLocalHour(city: { tz?: string; utcOffset?: string }, now = new Date()): number {
  const timeZone = city.tz?.trim()
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour: 'numeric',
        minute: 'numeric',
        hourCycle: 'h23',
      }).formatToParts(now)
      const hour = Number(parts.find((part) => part.type === 'hour')?.value)
      const minute = Number(parts.find((part) => part.type === 'minute')?.value)
      if (Number.isFinite(hour) && Number.isFinite(minute)) {
        return (hour === 24 ? 0 : hour) + minute / 60
      }
    } catch {
      // 时区名无效时改用偏移。
    }
  }
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(city.utcOffset?.trim() ?? '')
  const sign = match?.[1] === '-' ? -1 : 1
  const offset = match ? sign * (Number(match[2]) * 60 + Number(match[3])) : 0
  const shifted = new Date(now.getTime() + offset * 60_000)
  return shifted.getUTCHours() + shifted.getUTCMinutes() / 60
}
