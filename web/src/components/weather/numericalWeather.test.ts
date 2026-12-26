import assert from 'node:assert/strict'
import type { StoredForecastCache } from '../../lib/weatherForecastCache'
import { setLocale } from '../../i18n'
import {
  forecastKindsForNumericalSlots,
  readNumericalWeatherItem,
  uvLevelLabel,
} from './numericalWeather'

setLocale('zh-CN')

// 最小化按需拉取映射
assert.deepEqual(forecastKindsForNumericalSlots(['none', 'none']), [])
assert.deepEqual(forecastKindsForNumericalSlots(['condition', 'none']), ['hourly'])
assert.deepEqual(forecastKindsForNumericalSlots(['condition', 'wind']), ['hourly'])
assert.deepEqual(forecastKindsForNumericalSlots(['condition', 'uv']), ['hourly', 'daily'])
assert.deepEqual(forecastKindsForNumericalSlots(['sun', 'aqi']), ['sun', 'air'])
assert.deepEqual(forecastKindsForNumericalSlots(['precip', 'none']), ['minutely', 'hourly'])

const city = { tz: 'Asia/Shanghai', utcOffset: '+08:00' }
const fetchedAt = Date.parse('2026-12-20T09:00:00Z') // 北京时间 17:00

const cache: StoredForecastCache = {
  v: 1,
  cityId: '101010100',
  hourly: {
    fetchedAt,
    data: {
      hourly: [
        {
          fxTime: '2026-12-20T16:00+08:00',
          temp: '12',
          icon: '100',
          windSpeed: '14',
          wind360: '45',
          pop: '20',
          precip: '0.0',
        },
        {
          fxTime: '2026-12-20T19:00+08:00',
          temp: '8',
          icon: '150',
          windSpeed: '10',
          wind360: '90',
          pop: '5',
          precip: '0.0',
        },
      ],
    },
  },
  daily: {
    fetchedAt,
    data: {
      daily: [
        {
          fxDate: '2026-12-20',
          sunrise: '07:32',
          sunset: '16:53',
          tempMax: '14',
          tempMin: '2',
          uvIndex: '0',
        },
        {
          fxDate: '2026-12-21',
          sunrise: '07:33',
          sunset: '16:54',
          tempMax: '13',
          tempMin: '1',
          uvIndex: '4',
        },
      ],
    },
  },
  sun: {
    fetchedAt,
    date: '20261220',
    data: {
      sunrise: '2026-12-20T07:32+08:00',
      sunset: '2026-12-20T16:53+08:00',
    },
  },
  air: {
    fetchedAt,
    data: {
      indexes: [
        { code: 'cn-mee', aqi: 42, category: '优' },
      ],
    },
  },
  minutely: {
    fetchedAt,
    data: {
      summary: '未来两小时无降水',
      minutely: Array.from({ length: 24 }, () => ({ precip: '0.00' })),
    },
  },
}

// none 不展示
assert.equal(readNumericalWeatherItem('none', cache, city, new Date('2026-12-20T08:10:00Z')), null)

// 1. 天气状况（白天晴 + 公制/英制温度）
assert.deepEqual(
  readNumericalWeatherItem('condition', cache, city, new Date('2026-12-20T08:10:00Z'), 'metric'),
  { icon: 'sun.max.fill', text: '12°' },
)
assert.deepEqual(
  readNumericalWeatherItem('condition', cache, city, new Date('2026-12-20T08:10:00Z'), 'imperial'),
  { icon: 'sun.max.fill', text: '54°' },
)
// 夜间图标 150 → 月亮
assert.deepEqual(
  readNumericalWeatherItem('condition', cache, city, new Date('2026-12-20T11:30:00Z'), 'metric'),
  { icon: 'moon.stars.fill', text: '8°' },
)

// 2. 日出与日落：日出前看日出、白天看日落、日落后看次日日出
assert.deepEqual(
  readNumericalWeatherItem('sun', cache, city, new Date('2026-12-19T22:30:00Z')), // 北京 06:30
  { icon: 'sunrise.fill', text: '07:32' },
)
assert.deepEqual(
  readNumericalWeatherItem('sun', cache, city, new Date('2026-12-20T04:00:00Z')), // 北京 12:00
  { icon: 'sunset.fill', text: '16:53' },
)
assert.deepEqual(
  readNumericalWeatherItem('sun', cache, city, new Date('2026-12-20T09:17:00Z')), // 北京 17:17
  { icon: 'sunrise.fill', text: '07:33' },
)

// 3. 空气质量
assert.deepEqual(
  readNumericalWeatherItem('aqi', cache, city, new Date('2026-12-20T08:10:00Z')),
  { icon: 'aqi.low', text: 'AQI 42 优' },
)
assert.deepEqual(
  readNumericalWeatherItem(
    'aqi',
    { ...cache, air: { fetchedAt, data: { indexes: [{ code: 'cn-mee', aqi: 135, category: '轻度污染' }] } } },
    city,
  ),
  { icon: 'aqi.high', text: 'AQI 135 轻度污染' },
)

// 4. 紫外线指数
assert.deepEqual(
  readNumericalWeatherItem('uv', cache, city, new Date('2026-12-20T08:10:00Z')),
  { icon: 'sun.max.fill', text: 'UVI 0 低' },
)
assert.equal(uvLevelLabel(0), '低')
assert.equal(uvLevelLabel(4), '中等')
assert.equal(uvLevelLabel(7), '高')
assert.equal(uvLevelLabel(9), '很高')
assert.equal(uvLevelLabel(12), '极高')

// 5. 降水：无雨回落降水概率；两小时内有雨显示到达时间
assert.deepEqual(
  readNumericalWeatherItem('precip', cache, city, new Date('2026-12-20T08:10:00Z')),
  { icon: 'cloud.drizzle.fill', text: '20%' },
)
const rainyCache: StoredForecastCache = {
  ...cache,
  minutely: {
    fetchedAt,
    data: {
      summary: '15分钟后开始下雨',
      minutely: [
        { precip: '0.00' },
        { precip: '0.00' },
        { precip: '0.00' },
        { precip: '0.45' },
      ],
    },
  },
}
assert.deepEqual(
  readNumericalWeatherItem('precip', rainyCache, city, new Date('2026-12-20T08:10:00Z')),
  { icon: 'cloud.drizzle.fill', text: '15分后' },
)

// 6. 风（方向 + 公制/英制风速）
assert.deepEqual(
  readNumericalWeatherItem('wind', cache, city, new Date('2026-12-20T08:10:00Z'), 'metric'),
  { icon: 'wind', text: '东北 14km/h' },
)
assert.deepEqual(
  readNumericalWeatherItem('wind', cache, city, new Date('2026-12-20T08:10:00Z'), 'imperial'),
  { icon: 'wind', text: '东北 9mile/h' },
)

// 缺少缓存时的占位显示
assert.deepEqual(readNumericalWeatherItem('condition', null, city), { icon: 'cloud.fill', text: '—°' })
assert.deepEqual(readNumericalWeatherItem('sun', null, city), { icon: 'sunrise.fill', text: '—' })
assert.deepEqual(readNumericalWeatherItem('aqi', null, city), { icon: 'aqi.medium', text: 'AQI —' })
assert.deepEqual(readNumericalWeatherItem('uv', null, city), { icon: 'sun.max.fill', text: 'UVI —' })
assert.deepEqual(readNumericalWeatherItem('precip', null, city), { icon: 'cloud.drizzle.fill', text: '—' })
assert.deepEqual(readNumericalWeatherItem('wind', null, city), { icon: 'wind', text: '—' })

console.log('numerical weather ok')
