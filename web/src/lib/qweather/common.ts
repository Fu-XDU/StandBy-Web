/** 多数 v7 接口都会带上的数据来源和许可。 */
export interface QWeatherRefer {
  sources?: string[]
  license?: string[]
}

export function requireText(value: string, message: string): string {
  const trimmed = value.trim()
  if (!trimmed) throw new Error(message)
  return trimmed
}

/** yyyyMMdd */
export function requireDate(date: string, label: string): string {
  const value = date.trim()
  if (!/^\d{8}$/.test(value)) throw new Error(`${label}需要是 yyyyMMdd`)
  const month = Number(value.slice(4, 6))
  const day = Number(value.slice(6, 8))
  if (month < 1 || month > 12 || day < 1 || day > 31) throw new Error(`${label}需要是 yyyyMMdd`)
  return value
}

/** 24 时制 HHmm */
export function requireHHmm(time: string, label: string): string {
  const value = time.trim()
  if (!/^\d{4}$/.test(value)) throw new Error(`${label}需要是 HHmm`)
  const hour = Number(value.slice(0, 2))
  const minute = Number(value.slice(2))
  if (hour > 23 || minute > 59) throw new Error(`${label}需要是 HHmm`)
  return value
}

/** 时区偏移，例如 0800 或 -0530 */
export function requireTimeZone(tz: string): string {
  const value = tz.trim()
  if (!/^-?\d{4}$/.test(value)) throw new Error('时区需要是 HHmm 偏移，例如 0800 或 -0530')
  return value
}

/** 和风路径里的经纬度最多两位小数。 */
export function coordinate(value: number, label: string, min: number, max: number): string {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${label}需要在 ${min} 到 ${max} 之间`)
  }
  return value.toFixed(2)
}
