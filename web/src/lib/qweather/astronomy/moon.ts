import type { QWeatherRequest } from '../client'
import { requireDate, requireText, type QWeatherRefer } from '../common'

/** 月升月落和月相。https://dev.qweather.com/docs/api/astronomy/moon-and-moon-phase/ */
const PATH = '/v7/astronomy/moon'

export interface MoonQuery {
  /** LocationID，或英文逗号分隔的经度,纬度（最多两位小数） */
  location: string
  /** yyyyMMdd，最多未来 60 天（含今天） */
  date: string
  lang?: string
}

export interface MoonPhaseItem {
  fxTime: string
  /** 月相数值，0 为新月，0.5 为满月 */
  value: string
  name: string
  /** 照明度，百分比 */
  illumination: string
  icon: string
}

export interface MoonResponse {
  code: string
  updateTime: string
  fxLink: string
  /** 可能为空 */
  moonrise?: string
  /** 可能为空 */
  moonset?: string
  moonPhase: MoonPhaseItem[]
  refer?: QWeatherRefer
}

export function moonPhase(request: QWeatherRequest, query: MoonQuery): Promise<MoonResponse> {
  const location = requireText(query.location, '月相缺少 location')
  const date = requireDate(query.date, '月相的 date ')
  return request<MoonResponse>(PATH, {
    location,
    date,
    lang: query.lang,
  })
}
