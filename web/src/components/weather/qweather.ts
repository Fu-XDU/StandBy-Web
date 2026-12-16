import type { SceneKey } from './types'

export interface QWeatherCondition {
  code: number
  textZh: string
  textEn: string
  /** 映射到的视觉场景（同一天气场景族共用一套渲染参数，强度由不同场景档位区分） */
  scene: SceneKey
  /** 同场景下区分云量，不设置时沿用场景默认值。 */
  coverPct?: number
  /** 降水强度百分比 0..100（仅降水类天气码；用于区分小雨→特大暴雨、小雪→暴雪的粒子/雨纹密度） */
  precipPct?: number
}

/** 和风天气天气状况码（qweather-conditions.csv，共 54 条，含 999 未知） */
export const QWEATHER_CONDITIONS: QWeatherCondition[] = [
  { code: 100, textZh: '晴', textEn: 'Sunny', scene: 'clear' },
  { code: 101, textZh: '多云', textEn: 'Cloudy', scene: 'cloudy' },
  { code: 102, textZh: '少云', textEn: 'Few Clouds', scene: 'partlyCloudy', coverPct: 24 },
  { code: 103, textZh: '晴间多云', textEn: 'Partly Cloudy', scene: 'partlyCloudy' },
  { code: 104, textZh: '阴', textEn: 'Overcast', scene: 'overcast' },
  { code: 300, textZh: '阵雨', textEn: 'Shower Rain', scene: 'rain', precipPct: 18 },
  { code: 301, textZh: '强阵雨', textEn: 'Heavy Shower Rain', scene: 'heavyRain', precipPct: 35 },
  { code: 302, textZh: '雷阵雨', textEn: 'Thundershower', scene: 'thunderstorm', precipPct: 50 },
  { code: 303, textZh: '强雷阵雨', textEn: 'Heavy Thunderstorm', scene: 'thunderstorm', precipPct: 75 },
  { code: 304, textZh: '雷阵雨伴有冰雹', textEn: 'Thundershower with Hail', scene: 'thunderstorm', precipPct: 60 },
  { code: 305, textZh: '小雨', textEn: 'Light Rain', scene: 'rain', coverPct: 78, precipPct: 10 },
  { code: 306, textZh: '中雨', textEn: 'Moderate Rain', scene: 'rain', coverPct: 88, precipPct: 20 },
  { code: 307, textZh: '大雨', textEn: 'Heavy Rain', scene: 'heavyRain', coverPct: 96, precipPct: 30 },
  { code: 308, textZh: '极端降雨', textEn: 'Extreme Rain', scene: 'heavyRain', precipPct: 100 },
  { code: 309, textZh: '毛毛雨/细雨', textEn: 'Drizzle Rain', scene: 'drizzle', precipPct: 15 },
  { code: 310, textZh: '暴雨', textEn: 'Rainstorm', scene: 'heavyRain', precipPct: 60 },
  { code: 311, textZh: '大暴雨', textEn: 'Heavy Rainstorm', scene: 'heavyRain', precipPct: 75 },
  { code: 312, textZh: '特大暴雨', textEn: 'Severe Rainstorm', scene: 'heavyRain', precipPct: 90 },
  { code: 313, textZh: '冻雨', textEn: 'Freezing Rain', scene: 'sleet', precipPct: 25 },
  { code: 314, textZh: '小到中雨', textEn: 'Light to Moderate Rain', scene: 'rain', coverPct: 83, precipPct: 15 },
  { code: 315, textZh: '中到大雨', textEn: 'Moderate to Heavy Rain', scene: 'heavyRain', coverPct: 92, precipPct: 25 },
  { code: 316, textZh: '大到暴雨', textEn: 'Heavy Rain to Rainstorm', scene: 'heavyRain', coverPct: 98, precipPct: 45 },
  { code: 317, textZh: '暴雨到大暴雨', textEn: 'Rainstorm to Heavy Rainstorm', scene: 'heavyRain', precipPct: 68 },
  { code: 318, textZh: '大暴雨到特大暴雨', textEn: 'Heavy to Severe Rainstorm', scene: 'heavyRain', precipPct: 83 },
  { code: 399, textZh: '雨', textEn: 'Rain', scene: 'rain', coverPct: 88, precipPct: 20 },
  { code: 400, textZh: '小雪', textEn: 'Light Snow', scene: 'snow', coverPct: 76, precipPct: 10 },
  { code: 401, textZh: '中雪', textEn: 'Moderate Snow', scene: 'snow', coverPct: 86, precipPct: 25 },
  { code: 402, textZh: '大雪', textEn: 'Heavy Snow', scene: 'heavySnow', precipPct: 50 },
  { code: 403, textZh: '暴雪', textEn: 'Snowstorm', scene: 'heavySnow', coverPct: 100, precipPct: 85 },
  { code: 404, textZh: '雨夹雪', textEn: 'Sleet', scene: 'sleet', precipPct: 35 },
  { code: 405, textZh: '雨雪天气', textEn: 'Rain and Snow', scene: 'sleet', precipPct: 30 },
  { code: 406, textZh: '阵雨夹雪', textEn: 'Shower Rain and Snow', scene: 'sleet', precipPct: 25 },
  { code: 407, textZh: '阵雪', textEn: 'Snow Flurry', scene: 'snow', coverPct: 79, precipPct: 15 },
  { code: 408, textZh: '小到中雪', textEn: 'Light to Moderate Snow', scene: 'snow', coverPct: 81, precipPct: 18 },
  { code: 409, textZh: '中到大雪', textEn: 'Moderate to Heavy Snow', scene: 'heavySnow', coverPct: 91, precipPct: 35 },
  { code: 410, textZh: '大到暴雪', textEn: 'Heavy Snow to Snowstorm', scene: 'heavySnow', coverPct: 98, precipPct: 70 },
  { code: 499, textZh: '雪', textEn: 'Snow', scene: 'snow', precipPct: 20 },
  { code: 500, textZh: '薄雾', textEn: 'Mist', scene: 'fog' },
  { code: 501, textZh: '雾', textEn: 'Fog', scene: 'fog' },
  { code: 502, textZh: '霾', textEn: 'Haze', scene: 'haze' },
  { code: 503, textZh: '扬沙', textEn: 'Sand', scene: 'dust' },
  { code: 504, textZh: '浮尘', textEn: 'Dust', scene: 'dust' },
  { code: 507, textZh: '沙尘暴', textEn: 'Duststorm', scene: 'dust' },
  { code: 508, textZh: '强沙尘暴', textEn: 'Sandstorm', scene: 'dust' },
  { code: 509, textZh: '浓雾', textEn: 'Dense Fog', scene: 'fog' },
  { code: 510, textZh: '强浓雾', textEn: 'Strong Fog', scene: 'fog' },
  { code: 511, textZh: '中度霾', textEn: 'Moderate Haze', scene: 'haze' },
  { code: 512, textZh: '重度霾', textEn: 'Heavy Haze', scene: 'haze' },
  { code: 513, textZh: '严重霾', textEn: 'Severe Haze', scene: 'haze' },
  { code: 514, textZh: '大雾', textEn: 'Heavy Fog', scene: 'fog' },
  { code: 515, textZh: '特强浓雾', textEn: 'Extra Heavy Fog', scene: 'fog' },
  { code: 900, textZh: '热', textEn: 'Hot', scene: 'hot' },
  { code: 901, textZh: '冷', textEn: 'Cold', scene: 'cold' },
  { code: 999, textZh: '未知', textEn: 'Unknown', scene: 'cloudy' },
]

export const QWEATHER_BY_CODE: Record<number, QWeatherCondition> = Object.fromEntries(
  QWEATHER_CONDITIONS.map((item) => [item.code, item]),
)

export function qweatherScene(code: number): SceneKey {
  return QWEATHER_BY_CODE[code]?.scene ?? 'cloudy'
}

/** 从场景反查一个代表性天气码（开发面板下拉框回显用） */
export function qweatherCodeForScene(scene: SceneKey): number {
  return QWEATHER_CONDITIONS.find((item) => item.scene === scene)?.code ?? 399
}
