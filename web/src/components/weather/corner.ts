import { cityLocalDate, type StoredForecastCache } from '../../lib/weatherForecastCache'
import { readApiWeather } from './apiWeather'
import { weatherTodFor } from './params'
import type { TimeOfDay } from './types'
import { formatTemperature, formatWindSpeed, type WeatherUnitSystem } from './units'
import { t, tm } from '../../i18n'

/** 分钟降水一步 5 分钟，24 步正好两小时。 */
const PRECIP_STEPS = 24
const PRECIP_STEP_MIN = 5

export interface PrecipChart {
  summary: string
  bars: number[]
}

export interface TodayColumn {
  /** current：没有降水时用当前天气图标，不再画下雨符号 */
  icon: 'current' | 'cloud.drizzle.fill' | 'wind' | 'humidity.fill' | 'aqi.low' | 'aqi.medium' | 'aqi.high'
  value: string
  label: string
}

export interface HourColumn {
  label: string
  code: number
  tod: TimeOfDay
  temp: string
}

export interface DayColumn {
  label: string
  code: number
  high: string
  low: string
}

export interface CornerModel {
  /** 近两小时分钟降水里有没有雨。有雨时小时预报改画降水图。 */
  raining: boolean
  precip: PrecipChart | null
  today: TodayColumn[]
  hourly: HourColumn[]
  daily: DayColumn[]
}

interface Loose {
  [key: string]: unknown
}

interface TimedHour {
  at: number
  hour: number
  code: number
  temp: number
}

export function readCorner(
  cache: StoredForecastCache | null,
  city: { tz?: string; utcOffset?: string } | null,
  now = new Date(),
  unit: WeatherUnitSystem = 'metric',
): CornerModel {
  const precip = readTwoHourPrecip(cache?.minutely?.data)
  const sun = sunHours(cache, city, now)
  const today = city ? cityLocalDate(city, now) : formatYmd(now)
  return {
    raining: precip?.values.some((value) => value > 0) ?? false,
    precip: precip ? { summary: precip.summary, bars: precip.bars } : null,
    today: readTodayColumns(cache, city, now, precip?.values ?? null, unit),
    hourly: readHourColumns(cache?.hourly?.data, now.getTime(), sun.sunrise, sun.sunset, unit),
    daily: readDayColumns(cache?.daily?.data, today, unit),
  }
}

export function readTwoHourPrecip(data: unknown): { summary: string; bars: number[]; values: number[] } | null {
  const record = asRecord(data)
  if (!record || !Array.isArray(record.minutely) || !record.minutely.length) return null
  const values = record.minutely.slice(0, PRECIP_STEPS).map((item) => {
    const precip = finite(asRecord(item)?.precip)
    return precip != null ? Math.max(0, precip) : 0
  })
  while (values.length < PRECIP_STEPS) values.push(0)
  const max = Math.max(...values)
  return {
    summary: typeof record.summary === 'string' ? record.summary : '',
    bars: values.map((value) => (max > 0 ? value / max : 0)),
    values,
  }
}

/** 第一场雨离现在多久。正在下是「现在」，没有是「无」。 */
export function rainArrival(values: number[]): string {
  const index = values.findIndex((value) => value > 0)
  if (index < 0) return t('weather.rainNone')
  if (index === 0) return t('weather.rainNow')
  return t('weather.rainIn', { min: index * PRECIP_STEP_MIN })
}

function readTodayColumns(
  cache: StoredForecastCache | null,
  city: { tz?: string; utcOffset?: string } | null,
  now: Date,
  precipValues: number[] | null,
  unit: WeatherUnitSystem,
): TodayColumn[] {
  const zone = city?.tz?.trim() || browserTimeZone()
  const patch = cache ? readApiWeather(cache, { tz: zone, utcOffset: city?.utcOffset }, now) : null
  const air = readAirMetric(cache?.air?.data)
  const rainingSoon = precipValues?.some((value) => value > 0) ?? false
  return [
    {
      icon: rainingSoon ? 'cloud.drizzle.fill' : 'current',
      value: precipValues ? rainArrival(precipValues) : '—',
      label: t('weather.rain'),
    },
    { icon: 'wind', value: patch?.windSpeed != null ? formatWindSpeed(patch.windSpeed, unit) : '—', label: t('weather.wind') },
    { icon: 'humidity.fill', value: patch?.humidity != null ? `${Math.round(patch.humidity)}%` : '—', label: t('weather.humidity') },
    air,
  ]
}

/** 这一列的数字是空气质量指数，不是污染物浓度。标签用指数自己的简称。 */
function readAirMetric(data: unknown): TodayColumn {
  const indexes = readList(data, 'indexes')
    .map((item) => ({ item, aqi: finite(item.aqi) }))
    .filter((item): item is { item: Loose; aqi: number } => item.aqi != null && item.aqi >= 0 && item.aqi <= 500)
  const chosen =
    findAir(indexes, ['cn-mee', 'qaqi']) ??
    indexes.find((item) => typeof item.item.category === 'string' && /优|良|污染/.test(item.item.category)) ??
    findAir(indexes, ['us-epa']) ??
    indexes[0]
  if (!chosen) return { icon: 'aqi.medium', value: '—', label: 'AQI' }
  const aqi = Math.round(Math.min(500, chosen.aqi))
  return {
    icon: aqiIcon(aqi),
    value: String(aqi),
    label: airLabel(String(chosen.item.code ?? ''), chosen.item.name),
  }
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

const AIR_LABELS: Record<string, string> = {
  aqi: 'AQI',
  qaqi: 'QAQI',
  'pm2.5': 'PM2.5',
  pm25: 'PM2.5',
  pm2p5: 'PM2.5',
  pm10: 'PM10',
  o3: 'O₃',
  no2: 'NO₂',
  so2: 'SO₂',
  co: 'CO',
}

function airLabel(code: string, name: unknown): string {
  const fromName = typeof name === 'string' ? AIR_LABELS[compactAirName(name)] : undefined
  if (fromName) return fromName
  const key = code.trim().toLowerCase()
  if (key === 'qaqi') return 'QAQI'
  if (key === 'cn-mee' || key === 'us-epa') return 'AQI'
  return 'AQI'
}

function compactAirName(name: string): string {
  return name
    .replace(/[（(].*[）)]/g, '')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase()
}

function aqiIcon(aqi: number | undefined): TodayColumn['icon'] {
  if (aqi == null) return 'aqi.medium'
  if (aqi <= 50) return 'aqi.low'
  if (aqi <= 100) return 'aqi.medium'
  return 'aqi.high'
}

/**
 * 预报够长时按 3 小时间隔取 4 档，和待机页上的 9时 / 12时 / 15时 / 18时一样。
 * 剩下不足 4 档，或对不齐间隔时，改用接下来连续的几小时。
 */
export function readHourColumns(
  data: unknown,
  nowMs: number,
  sunrise: number,
  sunset: number,
  unit: WeatherUnitSystem = 'metric',
): HourColumn[] {
  const items = readList(data, 'hourly')
    .map(parseHour)
    .filter((item): item is TimedHour => item != null)
    .sort((a, b) => a.at - b.at)
  const upcoming = items.filter((item) => item.at >= nowMs - 30 * 60_000)
  const source = upcoming.length ? upcoming : items.slice(-4)
  if (!source.length) return []
  const chosen = source.length > 4 ? pickEveryThreeHours(source) : source
  return chosen.slice(0, 4).map((item) => ({
    label: t('weather.hourLabel', { hour: item.hour }),
    code: item.code,
    tod: weatherTodFor(item.hour, sunrise, sunset),
    temp: `${formatTemperature(item.temp, unit)}°`,
  }))
}

function pickEveryThreeHours(source: TimedHour[]): TimedHour[] {
  const anchor = source[0].at
  const used = new Set<number>()
  const picked: TimedHour[] = []
  for (let step = 0; step < 4; step++) {
    const target = anchor + step * 3 * 60 * 60_000
    let best: TimedHour | null = null
    let bestDist = Infinity
    for (const item of source) {
      if (used.has(item.at)) continue
      const dist = Math.abs(item.at - target)
      if (dist < bestDist) {
        best = item
        bestDist = dist
      }
    }
    if (!best || bestDist > 90 * 60_000) continue
    used.add(best.at)
    picked.push(best)
  }
  return picked.length >= 4 ? picked : source.slice(0, 4)
}

export function readDayColumns(data: unknown, today: string, unit: WeatherUnitSystem = 'metric'): DayColumn[] {
  const days = readList(data, 'daily')
  const upcoming = days.filter((day) => {
    const date = ymd(day.fxDate)
    return date != null && date >= today
  })
  const source = (upcoming.length ? upcoming : days).slice(0, 4)
  const columns: DayColumn[] = []
  for (const day of source) {
    const date = ymd(day.fxDate)
    const high = finite(day.tempMax)
    const low = finite(day.tempMin)
    if (!date || high == null || low == null) continue
    columns.push({
      label: dayLabel(date, today),
      code: weatherCode(day.iconDay ?? day.iconNight),
      high: `${formatTemperature(high, unit)}°`,
      low: `${formatTemperature(low, unit)}°`,
    })
  }
  return columns
}

function parseHour(item: Loose): TimedHour | null {
  if (typeof item.fxTime !== 'string') return null
  const at = Date.parse(item.fxTime)
  const hour = clockHour(item.fxTime)
  const temp = finite(item.temp)
  if (!Number.isFinite(at) || hour == null || temp == null) return null
  return { at, hour: Math.floor(hour), code: weatherCode(item.icon), temp }
}

function sunHours(
  cache: StoredForecastCache | null,
  city: { tz?: string; utcOffset?: string } | null,
  now: Date,
): { sunrise: number; sunset: number } {
  const sun = asRecord(cache?.sun?.data)
  const today = city ? cityLocalDate(city, now) : formatYmd(now)
  const days = readList(cache?.daily?.data, 'daily')
  const daily = days.find((day) => ymd(day.fxDate) === today) ?? days[0]
  return {
    sunrise: clockHour(sun?.sunrise) ?? clockHour(daily?.sunrise) ?? 6,
    sunset: clockHour(sun?.sunset) ?? clockHour(daily?.sunset) ?? 18,
  }
}

function clockHour(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const matched = /T(\d{2}):(\d{2})/.exec(value) ?? /^(\d{1,2}):(\d{2})/.exec(value.trim())
  if (!matched) return null
  const hour = Number(matched[1])
  const minute = Number(matched[2])
  if (hour > 24 || minute > 59) return null
  return hour + minute / 60
}

function weatherCode(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isInteger(n) && n >= 0 ? n : 999
}

function dayLabel(date: string, today: string): string {
  const diff = Math.round((utcDate(date).getTime() - utcDate(today).getTime()) / 86_400_000)
  if (diff === 0) return t('weather.today')
  if (diff === 1) return t('weather.tomorrow')
  return tm<string[]>('clock.weekdays')[utcDate(date).getUTCDay()]
}

function utcDate(ymdText: string): Date {
  return new Date(Date.UTC(Number(ymdText.slice(0, 4)), Number(ymdText.slice(4, 6)) - 1, Number(ymdText.slice(6, 8))))
}

function ymd(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const digits = value.replace(/-/g, '')
  return /^\d{8}$/.test(digits) ? digits : null
}

function formatYmd(now: Date): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}${month}${day}`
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

function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return undefined
  }
}
