import type { QWeatherRequest } from '../client'
import { requireDate, requireText, type QWeatherRefer } from '../common'

/** 日出日落。https://dev.qweather.com/docs/api/astronomy/sunrise-sunset/ */
const PATH = '/v7/astronomy/sun'

export interface SunriseSunsetQuery {
  /** LocationID，或英文逗号分隔的经度,纬度（最多两位小数） */
  location: string
  /** yyyyMMdd，最多未来 60 天（含今天） */
  date: string
}

export interface SunriseSunsetResponse {
  code: string
  updateTime: string
  fxLink: string
  /** 高纬度地区可能为空 */
  sunrise?: string
  /** 高纬度地区可能为空 */
  sunset?: string
  refer?: QWeatherRefer
}

export function sunriseSunset(request: QWeatherRequest, query: SunriseSunsetQuery): Promise<SunriseSunsetResponse> {
  const location = requireText(query.location, '日出日落缺少 location')
  const date = requireDate(query.date, '日出日落的 date ')
  return request<SunriseSunsetResponse>(PATH, { location, date })
}
