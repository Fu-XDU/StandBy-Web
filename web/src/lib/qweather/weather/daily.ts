import type { QWeatherRequest } from '../client'
import { requireText, type QWeatherRefer } from '../common'

/** 每日预报天数。https://dev.qweather.com/docs/api/weather/weather-daily-forecast-webapi-v7/ */
export type DailyForecastDays = '3d' | '7d' | '10d' | '15d' | '30d'

export interface DailyForecastQuery {
  days: DailyForecastDays
  /** LocationID，或英文逗号分隔的经度,纬度（最多两位小数） */
  location: string
  lang?: string
}

export interface DailyForecastItem {
  fxDate: string
  /** 高纬度地区可能为空 */
  sunrise?: string
  /** 高纬度地区可能为空 */
  sunset?: string
  /** 可能为空 */
  moonrise?: string
  /** 可能为空 */
  moonset?: string
  moonPhase: string
  moonPhaseIcon: string
  tempMax: string
  tempMin: string
  iconDay: string
  textDay: string
  iconNight: string
  textNight: string
  wind360Day: string
  windDirDay: string
  windScaleDay: string
  windSpeedDay: string
  wind360Night: string
  windDirNight: string
  windScaleNight: string
  windSpeedNight: string
  humidity: string
  precip: string
  pressure: string
  uvIndex: string
  /** 公里 */
  vis: string
  cloud: string
}

export interface DailyForecastResponse {
  code: string
  updateTime: string
  fxLink: string
  daily: DailyForecastItem[]
  refer?: QWeatherRefer
}

const DAYS: readonly DailyForecastDays[] = ['3d', '7d', '10d', '15d', '30d']

export function dailyForecast(request: QWeatherRequest, query: DailyForecastQuery): Promise<DailyForecastResponse> {
  if (!DAYS.includes(query.days)) throw new Error('每日预报的 days 需要是 3d、7d、10d、15d 或 30d')
  const location = requireText(query.location, '每日预报缺少 location')
  return request<DailyForecastResponse>(`/v7/weather/${query.days}`, {
    location,
    lang: query.lang,
  })
}
