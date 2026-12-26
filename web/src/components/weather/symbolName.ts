import type { TimeOfDay } from './types'

/** 和风白天天气码 → 已有的 SF Symbol。没有单独图标的码共用最接近的一枚。 */
const SYMBOL_BY_CODE: Record<number, string> = {
  100: 'sun.max.fill',
  101: 'cloud.sun.fill',
  102: 'cloud.sun.fill',
  103: 'cloud.sun.fill',
  104: 'cloud.fill',
  300: 'cloud.rain.fill',
  301: 'cloud.heavyrain.fill',
  302: 'cloud.bolt.rain.fill',
  303: 'cloud.bolt.rain.fill',
  304: 'cloud.bolt.rain.fill',
  305: 'cloud.rain.fill',
  306: 'cloud.rain.fill',
  307: 'cloud.heavyrain.fill',
  308: 'cloud.heavyrain.fill',
  309: 'cloud.drizzle.fill',
  310: 'cloud.heavyrain.fill',
  311: 'cloud.heavyrain.fill',
  312: 'cloud.heavyrain.fill',
  313: 'cloud.sleet.fill',
  314: 'cloud.rain.fill',
  315: 'cloud.heavyrain.fill',
  316: 'cloud.heavyrain.fill',
  317: 'cloud.heavyrain.fill',
  318: 'cloud.heavyrain.fill',
  399: 'cloud.rain.fill',
  400: 'snowflake',
  401: 'cloud.snow.fill',
  402: 'cloud.snow.fill',
  403: 'cloud.snow.fill',
  404: 'cloud.sleet.fill',
  405: 'cloud.sleet.fill',
  406: 'cloud.sleet.fill',
  407: 'snowflake',
  408: 'cloud.snow.fill',
  409: 'cloud.snow.fill',
  410: 'cloud.snow.fill',
  499: 'snowflake',
  500: 'cloud.fog.fill',
  501: 'cloud.fog.fill',
  502: 'sun.haze.fill',
  503: 'sun.dust.fill',
  504: 'sun.dust.fill',
  507: 'sun.dust.fill',
  508: 'sun.dust.fill',
  509: 'cloud.fog.fill',
  510: 'cloud.fog.fill',
  511: 'sun.haze.fill',
  512: 'sun.haze.fill',
  513: 'sun.haze.fill',
  514: 'cloud.fog.fill',
  515: 'cloud.fog.fill',
  900: 'thermometer.sun.fill',
  901: 'thermometer.snowflake',
  999: 'cloud.fill',
}

const NIGHT_TO_DAY: Record<number, number> = {
  150: 100,
  151: 101,
  152: 102,
  153: 103,
  154: 104,
  350: 300,
  351: 301,
  456: 406,
  457: 407,
}

export function conditionSymbolName(code: number, tod: TimeOfDay): string {
  const dayCode = NIGHT_TO_DAY[code] ?? code
  const night = tod === 'night' || dayCode !== code
  if (night && dayCode === 100) return 'moon.stars.fill'
  if (night && (dayCode === 101 || dayCode === 102 || dayCode === 103)) return 'cloud.moon.fill'
  return SYMBOL_BY_CODE[dayCode] ?? 'cloud.fill'
}
