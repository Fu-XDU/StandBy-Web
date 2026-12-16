import type { QWeatherRequest } from '../client'
import { requireText, type QWeatherRefer } from '../common'

/** 逐小时预报小时数。https://dev.qweather.com/docs/api/weather/weather-hourly-forecast-webapi-v7/ */
export type HourlyForecastHours = '24h' | '72h' | '168h'

export interface HourlyForecastQuery {
  hours: HourlyForecastHours
  /** LocationID，或英文逗号分隔的经度,纬度（最多两位小数） */
  location: string
  lang?: string
}

export interface HourlyForecastItem {
  fxTime: string
  temp: string
  icon: string
  text: string
  wind360: string
  windDir: string
  windScale: string
  /** 公里/小时 */
  windSpeed: string
  /** 相对湿度，百分比 */
  humidity: string
  /** 毫米 */
  precip: string
  /** 百帕 */
  pressure: string
  /** 云量，百分比 */
  cloud: string
  /** 露点温度 */
  dew: string
  /** 降水概率，百分比。可能为空 */
  pop?: string
}

export interface HourlyForecastResponse {
  code: string
  updateTime: string
  fxLink: string
  hourly: HourlyForecastItem[]
  refer?: QWeatherRefer
}

const HOURS: readonly HourlyForecastHours[] = ['24h', '72h', '168h']

export function hourlyForecast(request: QWeatherRequest, query: HourlyForecastQuery): Promise<HourlyForecastResponse> {
  if (!HOURS.includes(query.hours)) throw new Error('逐小时预报的 hours 需要是 24h、72h 或 168h')
  const location = requireText(query.location, '逐小时预报缺少 location')
  return request<HourlyForecastResponse>(`/v7/weather/${query.hours}`, {
    location,
    lang: query.lang,
  })
}
