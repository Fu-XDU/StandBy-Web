import { ref } from 'vue'
import { useLocalStorageSync } from '@/composables/useLocalStorageSync'
import { NUMERICAL_WEATHER_SLOTS, type NumericalWeatherSlot } from './numericalWeather'

const SLOT_SET = new Set<string>(NUMERICAL_WEATHER_SLOTS)

function parseSlot(value: unknown): NumericalWeatherSlot {
  return typeof value === 'string' && SLOT_SET.has(value) ? (value as NumericalWeatherSlot) : 'none'
}

/** 数字表盘右侧上方天气信息。只存在本机，不进远程配置。 */
export const numericalWeatherTop = ref<NumericalWeatherSlot>('none')

/** 数字表盘右侧下方天气信息。只存在本机，不进远程配置。 */
export const numericalWeatherBottom = ref<NumericalWeatherSlot>('none')

useLocalStorageSync('numericalWeatherTop', numericalWeatherTop, { parser: parseSlot })
useLocalStorageSync('numericalWeatherBottom', numericalWeatherBottom, { parser: parseSlot })
