import { computed } from 'vue'
import { weatherForecast } from '@/composables/useWeatherForecast'
import { useWeatherSettings } from '@/composables/useWeatherSettings'

/** 缺的是 API 还是城市。两者都有时不再提示。 */
export type WeatherSetupHint = 'api' | 'city'

/** API 已通过校验，且当前城市有可展示的预报。 */
export function useWeatherReady() {
  const { credentialReady, selectedCity } = useWeatherSettings()
  const weatherReady = computed(() => {
    if (!credentialReady.value || !selectedCity.value) return false
    const cache = weatherForecast.value
    if (!cache || cache.cityId !== selectedCity.value.id) return false
    return cache.hourly != null || cache.daily != null
  })
  const setupHint = computed<WeatherSetupHint | null>(() => {
    if (!credentialReady.value) return 'api'
    if (!selectedCity.value) return 'city'
    return null
  })
  return { weatherReady, setupHint }
}
