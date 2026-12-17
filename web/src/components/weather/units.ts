/** 展示用的单位。接口数据保持公制，只在显示前换算。 */
export type WeatherUnitSystem = 'metric' | 'imperial'

/** 国际英里，公里与英里、km/h 与 mile/h 都用这个。 */
const KM_PER_MILE = 1.609344

export function parseWeatherUnit(value: unknown): WeatherUnitSystem {
  return value === 'imperial' ? 'imperial' : 'metric'
}

/** 摄氏度 → 展示用整数。英制为华氏度。 */
export function formatTemperature(celsius: number, unit: WeatherUnitSystem): number {
  const value = unit === 'imperial' ? (celsius * 9) / 5 + 32 : celsius
  return Math.round(value)
}

/** 公里/小时 → `9km/h` 或 `6mile/h`。 */
export function formatWindSpeed(kmh: number, unit: WeatherUnitSystem): string {
  const value = unit === 'imperial' ? kmh / KM_PER_MILE : kmh
  return `${Math.round(value)}${unit === 'imperial' ? 'mile/h' : 'km/h'}`
}

/** 公里 → `10km` 或 `6mile`。和风每日预报的 vis 是公里。 */
export function formatVisibility(km: number, unit: WeatherUnitSystem): string {
  const value = unit === 'imperial' ? km / KM_PER_MILE : km
  return `${Math.round(value)}${unit === 'imperial' ? 'mile' : 'km'}`
}
