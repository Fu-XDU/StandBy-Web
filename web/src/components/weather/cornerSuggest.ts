import { weatherTodFor } from './params'

export type SuggestedCornerView = 'today' | 'hourly' | 'daily'

/**
 * 「建议」按当天时段选画面：
 * 日出后至 14:00 前是今日详情，14:00 后至日落前是小时预报，落日后至次日日出前是每日预报。
 * 若日落早于 14:00，日落后直接进入每日预报。
 */
export function suggestedCornerView(time: number, sunrise: number, sunset: number): SuggestedCornerView {
  if (weatherTodFor(time, sunrise, sunset) === 'night') return 'daily'
  const hour = ((time % 24) + 24) % 24
  return hour < 14 ? 'today' : 'hourly'
}
