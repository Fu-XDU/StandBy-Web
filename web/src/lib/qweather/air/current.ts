import type { QWeatherRequest } from '../client'
import { coordinate } from '../common'

/** 实时空气质量。https://dev.qweather.com/docs/api/air-quality/air-current/ */
export interface AirCurrentQuery {
  /** 纬度，十进制，最多两位小数 */
  latitude: number
  /** 经度，十进制，最多两位小数 */
  longitude: number
  lang?: string
}

export interface AirColor {
  red: number
  green: number
  blue: number
  /** 0 到 1 */
  alpha: number
}

export interface AirPollutantRef {
  code: string
  name: string
  fullName: string
}

export interface AirHealthAdvice {
  /** 可能为空 */
  generalPopulation?: string
  /** 可能为空 */
  sensitivePopulation?: string
}

export interface AirHealth {
  /** 可能为空 */
  effect?: string
  /** 可能为空 */
  advice?: AirHealthAdvice
}

export interface AirIndex {
  code: string
  name: string
  aqi: number
  aqiDisplay: string
  level: string
  category: string
  color: AirColor
  primaryPollutant?: AirPollutantRef
  health?: AirHealth
}

export interface AirSubIndex {
  code: string
  aqi: number
  aqiDisplay: string
}

export interface AirPollutant {
  /** pm10、pm2p5、co、no、no2、so2、o3、nmhc 等 */
  code: string
  name: string
  fullName: string
  concentration: {
    value: number
    unit: string
  }
  subIndexes?: AirSubIndex[]
}

export interface AirStation {
  id: string
  name: string
}

export interface AirCurrentResponse {
  metadata: {
    tag: string
    /** 必须与当前数据共同显示 */
    attributions?: string[]
  }
  indexes: AirIndex[]
  pollutants: AirPollutant[]
  stations?: AirStation[]
}

export function airCurrent(request: QWeatherRequest, query: AirCurrentQuery): Promise<AirCurrentResponse> {
  const latitude = coordinate(query.latitude, '纬度', -90, 90)
  const longitude = coordinate(query.longitude, '经度', -180, 180)
  return request<AirCurrentResponse>(`/airquality/v1/current/${latitude}/${longitude}`, {
    lang: query.lang,
  })
}
