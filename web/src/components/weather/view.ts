import { QWEATHER_BY_CODE } from './qweather'
import type { SceneKey, TimeOfDay, WeatherParams } from './types'
import { qweatherConditionText } from '../../i18n'

/**
 * 背景层和信息层共用的天气视图。
 * 开发预览和以后的和风接口都填这一个结构：背景只负责画，信息层只负责读。
 */
export interface WeatherView {
  code: number
  textZh: string
  textEn: string
  text: string
  scene: SceneKey
  tod: TimeOfDay
  /** 云量 0..1 */
  cover: number
  /** 云层纵向偏移（设计单位，负值向上） */
  cloudShift: number
  params: WeatherParams
}

/** 云高滑杆满量程对应的设计单位平移 */
export const CLOUD_SHIFT_MAX = 320

/** 云高 0..100（50 = 默认）→ 设计单位偏移 */
export function cloudShiftFromPct(heightPct: number): number {
  return ((50 - heightPct) / 50) * CLOUD_SHIFT_MAX
}

export interface WeatherViewInput {
  code: number
  scene: SceneKey
  tod: TimeOfDay
  /** 云量 0..100 */
  coverPct: number
  /** 云高 0..100，50 为默认位置 */
  heightPct: number
  params: Omit<WeatherParams, 'precipPct'>
}

/** 把天气码、云量和运行时参数收成一份视图。降水强度跟天气码走，不单独手填。 */
export function buildWeatherView(input: WeatherViewInput): WeatherView {
  const item = QWEATHER_BY_CODE[input.code]
  return {
    code: input.code,
    textZh: item?.textZh ?? '未知',
    textEn: item?.textEn ?? 'Unknown',
    text: qweatherConditionText(input.code),
    scene: input.scene,
    tod: input.tod,
    cover: input.coverPct / 100,
    cloudShift: cloudShiftFromPct(input.heightPct),
    params: {
      ...input.params,
      precipPct: item?.precipPct ?? null,
    },
  }
}
