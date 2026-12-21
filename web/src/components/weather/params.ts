import type { SceneKey, TimeOfDay, WeatherParams } from './types'
import { t, tm } from '../../i18n'

/**
 * 中立默认值：在默认时间（白天 12:00 / 夜晚 00:00）、日出 06:00 日落 18:00、
 * 满月、无风、AQI 30（优）、湿度 50%、降水概率 100%、降水量 0 时，
 * 渲染结果与不接入这些参数时的既有画面完全一致。
 */
export const DEFAULT_WEATHER_PARAMS: WeatherParams = {
  windSpeed: 0,
  wind360: 270,
  temp: 20,
  humidity: 50,
  pop: 100,
  precip: 0,
  aqi: 30,
  pollutant: 'pm2p5',
  time: 12,
  sunrise: 6,
  sunset: 18,
  moonrise: 18,
  moonset: 6,
  moonPhase: 0.5,
  moonIllumination: null,
  rainbow: false,
  precipPct: null,
}

/**
 * 各降水场景的基准降水强度百分比：天气码的 precipPct 除以它得到场景发射器倍率。
 * 取值为该场景「既有画面（1.0×）」对应的降水档位，保证基准码切换后观感连续。
 */
export const PRECIP_REF_PCT: Partial<Record<SceneKey, number>> = {
  drizzle: 15,
  rain: 40,
  heavyRain: 80,
  thunderstorm: 50,
  sleet: 35,
  snow: 40,
  heavySnow: 75,
}

/** 降水场景（pop / precip 只对它们缩放降水强度） */
const PRECIP_SCENES: SceneKey[] = [
  'drizzle',
  'rain',
  'heavyRain',
  'thunderstorm',
  'sleet',
  'snow',
  'heavySnow',
]

export function isPrecipScene(key: SceneKey): boolean {
  return PRECIP_SCENES.includes(key)
}

/** 由当前时刻与日出日落推导白天/夜晚 */
export function weatherTodFor(time: number, sunrise: number, sunset: number): TimeOfDay {
  const t = ((time % 24) + 24) % 24
  const rise = ((sunrise % 24) + 24) % 24
  let set = ((sunset % 24) + 24) % 24
  if (set <= rise) set += 24
  let tt = t
  if (tt < rise) tt += 24
  return tt >= rise && tt < set ? 'day' : 'night'
}

/**
 * 气象风向（风的来向）→ 屏幕平面上的「风吹向」单位向量。
 * 屏幕坐标：x 向右=东，y 向下=南。
 * 例：西风 270° → (1, 0) 向右；北风 0° → (0, 1) 向下。
 */
export function windScreenVector(wind360: number): [number, number] {
  const rad = (wind360 * Math.PI) / 180
  return [-Math.sin(rad), Math.cos(rad)]
}

/** 中国 AQI 等级 1..6（对应空气质量 indexes[].level / category） */
export function aqiLevel(aqi: number): 1 | 2 | 3 | 4 | 5 | 6 {
  if (aqi <= 50) return 1
  if (aqi <= 100) return 2
  if (aqi <= 150) return 3
  if (aqi <= 200) return 4
  if (aqi <= 300) return 5
  return 6
}

export function aqiLevelLabel(aqi: number): string {
  return tm<string[]>('dev.aqiLevels')[aqiLevel(aqi) - 1]!
}

/** AQI → 霾色罩强度 0..1（50 以下为 0；50→100→150→200→300→500 逐级加重） */
export function aqiVeilAmount(aqi: number | null): number {
  if (aqi === null || !Number.isFinite(aqi) || aqi <= 50) return 0
  const v = Math.min(aqi, 500)
  if (v <= 100) return 0.04 + ((v - 50) / 50) * 0.08
  if (v <= 150) return 0.12 + ((v - 100) / 50) * 0.12
  if (v <= 200) return 0.24 + ((v - 150) / 50) * 0.12
  if (v <= 300) return 0.36 + ((v - 200) / 100) * 0.14
  return 0.5 + ((v - 300) / 200) * 0.15
}

/** 首要污染物 → 霾色罩颜色（0..1 RGB） */
export const POLLUTANT_VEIL_RGB: Record<string, [number, number, number]> = {
  pm2p5: [0.58, 0.55, 0.5],
  pm10: [0.76, 0.62, 0.42],
  o3: [0.68, 0.64, 0.46],
  no2: [0.62, 0.52, 0.4],
  so2: [0.64, 0.62, 0.46],
  co: [0.55, 0.55, 0.55],
}

export const POLLUTANT_OPTIONS: { code: string; label: string }[] = [
  { code: 'pm2p5', label: 'PM2.5' },
  { code: 'pm10', label: 'PM10' },
  { code: 'o3', label: 'O₃' },
  { code: 'no2', label: 'NO₂' },
  { code: 'so2', label: 'SO₂' },
  { code: 'co', label: 'CO' },
]

/** 月相 0..1 → 28 张 moonPhase 贴图索引（0=新月，14=满月） */
export function moonPhaseIndex(phase: number): number {
  const p = ((phase % 1) + 1) % 1
  return Math.floor(p * 28 + 0.5) % 28
}

/** 月相 0..1 → 照明度 0..1（新月 0，满月 1） */
export function moonIlluminationOf(phase: number): number {
  const p = ((phase % 1) + 1) % 1
  return (1 - Math.cos(2 * Math.PI * p)) / 2
}

const MOON_PHASE_KEYS: [max: number, key: string][] = [
  [0.03, 'new'],
  [0.22, 'waxingCrescent'],
  [0.28, 'firstQuarter'],
  [0.47, 'waxingGibbous'],
  [0.53, 'full'],
  [0.72, 'waningGibbous'],
  [0.78, 'lastQuarter'],
  [0.97, 'waningCrescent'],
]
export function moonPhaseName(phase: number): string {
  const p = ((phase % 1) + 1) % 1
  for (const [max, key] of MOON_PHASE_KEYS) if (p < max) return t(`dev.moonPhases.${key}`)
  return t('dev.moonPhases.new')
}

export function windDirLabel(wind360: number): string {
  const i = Math.round(((((wind360 % 360) + 360) % 360) / 45)) % 8
  const dir = tm<string[]>('dev.windDirs')[i]
  return t('dev.windFrom', { dir })
}

/** 小时数 → HH:MM */
export function fmtHour(h: number): string {
  const v = ((h % 24) + 24) % 24
  const hh = Math.floor(v)
  const mm = Math.round((v - hh) * 60)
  if (mm === 60) return `${String((hh + 1) % 24).padStart(2, '0')}:00`
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}
