import { ref } from 'vue'
import { useLocalStorageSync } from '@/composables/useLocalStorageSync'
import { suggestedCornerView } from './cornerSuggest'

export const WEATHER_CORNER_MODES = ['none', 'suggest', 'today', 'hourly', 'daily'] as const

export type WeatherCornerMode = (typeof WEATHER_CORNER_MODES)[number]

export type WeatherCornerView = Exclude<WeatherCornerMode, 'suggest'>

const CORNER_MODE_SET = new Set<string>(WEATHER_CORNER_MODES)

/** 右下角显示哪一种。只存在本机，不进远程配置。默认小时预报。 */
export const weatherCorner = ref<WeatherCornerMode>('hourly')

useLocalStorageSync('weatherCorner', weatherCorner, {
  parser: (value: unknown): WeatherCornerMode =>
    typeof value === 'string' && CORNER_MODE_SET.has(value) ? (value as WeatherCornerMode) : 'hourly',
})

export function resolveCornerView(
  mode: WeatherCornerMode,
  time: number,
  sunrise: number,
  sunset: number,
): WeatherCornerView {
  return mode === 'suggest' ? suggestedCornerView(time, sunrise, sunset) : mode
}
