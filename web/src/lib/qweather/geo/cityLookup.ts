import type { QWeatherRequest } from '../client'

/** 城市搜索。https://dev.qweather.com/docs/api/geoapi/city-lookup/ */
const PATH = '/geo/v2/city/lookup'

export interface CityLookupQuery {
  /** 地区名称、LocationID，或英文逗号分隔的经度,纬度 */
  location: string
  /** 上级行政区划，用来排除重名城市 */
  adm?: string
  /** 搜索范围，ISO 3166 国家或地区代码，例如 cn */
  range?: string
  /** 返回数量，1–20，默认 10 */
  number?: number
  /** 语言，例如 zh、en */
  lang?: string
}

export interface CityLocation {
  name: string
  id: string
  lat: string
  lon: string
  adm2: string
  adm1: string
  country: string
  tz: string
  utcOffset: string
  /** 1 表示夏令时，0 表示不是 */
  isDst: string
  type: string
  rank: string
  fxLink: string
}

export interface CityLookupResponse {
  code: string
  location: CityLocation[]
  refer?: {
    sources?: string[]
    license?: string[]
  }
}

export function cityLookup(request: QWeatherRequest, query: CityLookupQuery): Promise<CityLookupResponse> {
  const location = query.location.trim()
  if (!location) throw new Error('城市搜索缺少 location')
  if (query.number !== undefined && (!Number.isInteger(query.number) || query.number < 1 || query.number > 20)) {
    throw new Error('城市搜索的 number 需要是 1 到 20 的整数')
  }
  return request<CityLookupResponse>(PATH, {
    location,
    adm: query.adm,
    range: query.range,
    number: query.number,
    lang: query.lang,
  })
}
