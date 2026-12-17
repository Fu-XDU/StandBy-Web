import type { QWeatherRequest } from '../client'
import { requireDate, requireHHmm, requireText, requireTimeZone, type QWeatherRefer } from '../common'

/** 太阳高度角。https://dev.qweather.com/docs/api/astronomy/solar-elevation-angle/ */
const PATH = '/v7/astronomy/solar-elevation-angle'

export interface SolarElevationQuery {
  /** 英文逗号分隔的经度,纬度（最多两位小数）。不接受 LocationID */
  location: string
  /** yyyyMMdd */
  date: string
  /** HHmm，24 时制 */
  time: string
  /** 时区偏移，例如 0800 或 -0530 */
  tz: string
  /** 海拔，米 */
  alt: number
}

export interface SolarElevationResponse {
  code: string
  solarElevationAngle: string
  /** 0 度为正北 */
  solarAzimuthAngle: string
  /** 太阳时，HHmm */
  solarHour: string
  hourAngle: string
  refer?: QWeatherRefer
}

export function solarElevation(request: QWeatherRequest, query: SolarElevationQuery): Promise<SolarElevationResponse> {
  const location = requireText(query.location, '太阳高度角缺少 location')
  if (!location.includes(',')) throw new Error('太阳高度角的 location 需要是经度,纬度')
  if (!Number.isFinite(query.alt)) throw new Error('太阳高度角的 alt 需要是海拔米数')
  return request<SolarElevationResponse>(PATH, {
    location,
    date: requireDate(query.date, '太阳高度角的 date '),
    time: requireHHmm(query.time, '太阳高度角的 time '),
    tz: requireTimeZone(query.tz),
    alt: query.alt,
  })
}
