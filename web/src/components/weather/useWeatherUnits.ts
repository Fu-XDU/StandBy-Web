import { ref } from 'vue'
import { useLocalStorageSync } from '@/composables/useLocalStorageSync'
import { parseWeatherUnit, type WeatherUnitSystem } from './units'

/** 只存在本机，不进远程配置。默认公制。 */
export const weatherUnit = ref<WeatherUnitSystem>('metric')

useLocalStorageSync('weatherUnit', weatherUnit, {
  parser: parseWeatherUnit,
})
