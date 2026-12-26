import { cityLocalDate, type ForecastKind, type StoredForecastCache } from '../../lib/weatherForecastCache'
import { cityLocalHour, readApiWeather } from './apiWeather'
import { rainArrival, readTwoHourPrecip } from './corner'
import { aqiLevelLabel, weatherTodFor } from './params'
import { conditionSymbolName } from './symbolName'
import { formatTemperature, formatWindSpeed, type WeatherUnitSystem } from './units'
import { tm } from '../../i18n'

export const NUMERICAL_WEATHER_SLOTS = [
  'none',
  'condition',
  'sun',
  'aqi',
  'uv',
  'precip',
  'wind',
] as const

export type NumericalWeatherSlot = (typeof NUMERICAL_WEATHER_SLOTS)[number]

export interface NumericalWeatherItem {
  /** 对应 assets/symbols/*.svg 的文件名（不含后缀） */
  icon: string
  text: string
}

const SLOT_FORECAST_KINDS: Record<NumericalWeatherSlot, readonly ForecastKind[]> = {
  none: [],
  condition: ['hourly'],
  sun: ['sun'],
  aqi: ['air'],
  uv: ['daily'],
  precip: ['minutely', 'hourly'],
  wind: ['hourly'],
}

export function forecastKindsForNumericalSlot(slot: NumericalWeatherSlot): readonly ForecastKind[] {
  return SLOT_FORECAST_KINDS[slot]
}

export function forecastKindsForNumericalSlots(slots: readonly NumericalWeatherSlot[]): ForecastKind[] {
  const needed = new Set<ForecastKind>()
  for (const slot of slots) {
    for (const kind of SLOT_FORECAST_KINDS[slot]) {
      needed.add(kind)
    }
  }
  return Array.from(needed)
}

export function uvLevelLabel(uv: number): string {
  const levels = tm<string[]>('weather.uvLevels')
  if (uv <= 2) return levels[0]!
  if (uv <= 5) return levels[1]!
  if (uv <= 7) return levels[2]!
  if (uv <= 10) return levels[3]!
  return levels[4]!
}

interface Loose {
  [key: string]: unknown
}

export function readNumericalWeatherItem(
  slot: NumericalWeatherSlot,
  cache: StoredForecastCache | null,
  city: { tz?: string; utcOffset?: string } | null,
  now = new Date(),
  unit: WeatherUnitSystem = 'metric',
): NumericalWeatherItem | null {
  if (slot === 'none') return null
  switch (slot) {
    case 'condition':
      return readConditionItem(cache, city, now, unit)
    case 'sun':
      return readSunItem(cache, city, now)
    case 'aqi':
      return readAqiItem(cache)
    case 'uv':
      return readUvItem(cache, city, now)
    case 'precip':
      return readPrecipItem(cache, city, now)
    case 'wind':
      return readWindItem(cache, city, now, unit)
  }
}

function readConditionItem(
  cache: StoredForecastCache | null,
  city: { tz?: string; utcOffset?: string } | null,
  now: Date,
  unit: WeatherUnitSystem,
): NumericalWeatherItem {
  if (!cache || !city) return { icon: 'cloud.fill', text: '—°' }
  const hourly = pickTimed(readList(cache.hourly?.data, 'hourly'), now.getTime())
  const patch = readApiWeather(cache, city, now)
  const rawIcon = parseIntCode(hourly?.icon)
  const code = rawIcon ?? patch?.code ?? 999
  const timeH = patch?.timeH ?? cityLocalHour(city, now)
  const tod = weatherTodFor(timeH, patch?.sunriseH ?? 6, patch?.sunsetH ?? 18)
  const temp = patch?.temp
  return {
    icon: conditionSymbolName(code, tod),
    text: temp != null ? `${formatTemperature(temp, unit)}°` : '—°',
  }
}

function readSunItem(
  cache: StoredForecastCache | null,
  city: { tz?: string; utcOffset?: string } | null,
  now: Date,
): NumericalWeatherItem {
  if (!cache || !city) return { icon: 'sunrise.fill', text: '—' }
  const sun = asRecord(cache.sun?.data)
  const days = readList(cache.daily?.data, 'daily')
  const todayStr = cityLocalDate(city, now)
  const todayIndex = days.findIndex((day) => ymd(day.fxDate) === todayStr)
  const todayDaily = todayIndex >= 0 ? days[todayIndex] : days[0]
  const tomorrowDaily = todayIndex >= 0 ? days[todayIndex + 1] : days[1]

  const sunrise = parseClock(sun?.sunrise) ?? parseClock(todayDaily?.sunrise)
  const sunset = parseClock(sun?.sunset) ?? parseClock(todayDaily?.sunset)
  const tomorrowSunrise = parseClock(tomorrowDaily?.sunrise)

  const timeH = cityLocalHour(city, now)
  if (sunrise && timeH < sunrise.hours) {
    return { icon: 'sunrise.fill', text: sunrise.label }
  }
  if (sunset && timeH < sunset.hours) {
    return { icon: 'sunset.fill', text: sunset.label }
  }
  if (tomorrowSunrise) {
    return { icon: 'sunrise.fill', text: tomorrowSunrise.label }
  }
  if (sunrise) {
    return { icon: 'sunrise.fill', text: sunrise.label }
  }
  if (sunset) {
    return { icon: 'sunset.fill', text: sunset.label }
  }
  return { icon: 'sunrise.fill', text: '—' }
}

function readAqiItem(cache: StoredForecastCache | null): NumericalWeatherItem {
  const indexes = readList(cache?.air?.data, 'indexes')
    .map((item) => ({ item, aqi: finite(item.aqi) }))
    .filter((item): item is { item: Loose; aqi: number } => item.aqi != null && item.aqi >= 0 && item.aqi <= 500)
  const chosen =
    findAir(indexes, ['cn-mee', 'qaqi']) ??
    indexes.find((item) => typeof item.item.category === 'string' && /优|良|污染/.test(item.item.category)) ??
    findAir(indexes, ['us-epa']) ??
    indexes[0]
  if (!chosen) return { icon: 'aqi.medium', text: 'AQI —' }
  const aqi = Math.round(Math.min(500, chosen.aqi))
  const icon = aqi <= 50 ? 'aqi.low' : aqi <= 100 ? 'aqi.medium' : 'aqi.high'
  return {
    icon,
    text: `AQI ${aqi} ${aqiLevelLabel(aqi)}`,
  }
}

function readUvItem(
  cache: StoredForecastCache | null,
  city: { tz?: string; utcOffset?: string } | null,
  now: Date,
): NumericalWeatherItem {
  if (!cache || !city) return { icon: 'sun.max.fill', text: 'UVI —' }
  const days = readList(cache.daily?.data, 'daily')
  const todayStr = cityLocalDate(city, now)
  const todayDaily = days.find((day) => ymd(day.fxDate) === todayStr) ?? days[0]
  const uv = finite(todayDaily?.uvIndex)
  if (uv == null || uv < 0) return { icon: 'sun.max.fill', text: 'UVI —' }
  const rounded = Math.round(uv)
  return {
    icon: 'sun.max.fill',
    text: `UVI ${rounded} ${uvLevelLabel(rounded)}`,
  }
}

function readPrecipItem(
  cache: StoredForecastCache | null,
  city: { tz?: string; utcOffset?: string } | null,
  now: Date,
): NumericalWeatherItem {
  if (!cache || !city) return { icon: 'cloud.drizzle.fill', text: '—' }
  const precip = readTwoHourPrecip(cache.minutely?.data)
  if (precip?.values.some((value) => value > 0)) {
    return { icon: 'cloud.drizzle.fill', text: rainArrival(precip.values) }
  }
  const patch = readApiWeather(cache, city, now)
  if (patch?.pop != null) {
    return { icon: 'cloud.drizzle.fill', text: `${Math.round(patch.pop)}%` }
  }
  if (precip) {
    return { icon: 'cloud.drizzle.fill', text: rainArrival(precip.values) }
  }
  if (patch?.precip != null) {
    return { icon: 'cloud.drizzle.fill', text: `${patch.precip}mm` }
  }
  return { icon: 'cloud.drizzle.fill', text: '—' }
}

function readWindItem(
  cache: StoredForecastCache | null,
  city: { tz?: string; utcOffset?: string } | null,
  now: Date,
  unit: WeatherUnitSystem,
): NumericalWeatherItem {
  if (!cache || !city) return { icon: 'wind', text: '—' }
  const patch = readApiWeather(cache, city, now)
  if (patch?.windSpeed == null) return { icon: 'wind', text: '—' }
  const speed = formatWindSpeed(patch.windSpeed, unit)
  if (patch.wind360 != null) {
    const dirs = tm<string[]>('dev.windDirs')
    const dir = dirs[Math.round(patch.wind360 / 45) % 8]
    if (dir) return { icon: 'wind', text: `${dir} ${speed}` }
  }
  return { icon: 'wind', text: speed }
}

function findAir(
  indexes: { item: Loose; aqi: number }[],
  codes: string[],
): { item: Loose; aqi: number } | undefined {
  for (const code of codes) {
    const found = indexes.find((item) => String(item.item.code ?? '').toLowerCase() === code)
    if (found) return found
  }
  return undefined
}

function parseClock(value: unknown): { hours: number; label: string } | null {
  if (typeof value !== 'string') return null
  const matched = /T(\d{2}):(\d{2})/.exec(value) ?? /^(\d{1,2}):(\d{2})/.exec(value.trim())
  if (!matched) return null
  const hour = Number(matched[1])
  const minute = Number(matched[2])
  if (hour > 23 || minute > 59) return null
  return {
    hours: hour + minute / 60,
    label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  }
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

function parseIntCode(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isInteger(n) && n >= 0 ? n : null
}

function ymd(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const digits = value.replace(/-/g, '')
  return /^\d{8}$/.test(digits) ? digits : null
}

function finite(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(n) ? n : null
}

function readList(data: unknown, key: string): Loose[] {
  const list = asRecord(data)?.[key]
  if (!Array.isArray(list)) return []
  return list.filter((item): item is Loose => !!item && typeof item === 'object' && !Array.isArray(item))
}

function asRecord(value: unknown): Loose | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Loose
}
