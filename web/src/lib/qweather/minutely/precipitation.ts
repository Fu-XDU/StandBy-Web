import type { QWeatherRequest } from '../client'
import { requireText, type QWeatherRefer } from '../common'

/** 分钟级降水。https://dev.qweather.com/docs/api/minutely/minutely-precipitation/ */
const PATH = '/v7/minutely/5m'

export interface MinutelyPrecipitationQuery {
  /** 英文逗号分隔的经度,纬度（最多两位小数）。不接受 LocationID */
  location: string
  lang?: string
}

export interface MinutelyPrecipitationItem {
  fxTime: string
  /** 5 分钟累计降水量，毫米 */
  precip: string
  /** rain 或 snow */
  type: string
}

export interface MinutelyPrecipitationResponse {
  code: string
  updateTime: string
  fxLink: string
  summary: string
  minutely: MinutelyPrecipitationItem[]
  refer?: QWeatherRefer
}

export function minutelyPrecipitation(
  request: QWeatherRequest,
  query: MinutelyPrecipitationQuery,
): Promise<MinutelyPrecipitationResponse> {
  const location = requireText(query.location, '分钟级降水缺少 location')
  if (!location.includes(',')) throw new Error('分钟级降水的 location 需要是经度,纬度')
  return request<MinutelyPrecipitationResponse>(PATH, {
    location,
    lang: query.lang,
  })
}
