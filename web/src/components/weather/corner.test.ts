import assert from 'node:assert/strict'
import { setLocale } from '../../i18n'
import { rainArrival, readCorner, readDayColumns, readHourColumns, readTwoHourPrecip } from './corner'
import type { StoredForecastCache } from '../../lib/weatherForecastCache'

setLocale('zh-CN')

const city = { tz: 'Asia/Shanghai', utcOffset: '+08:00' }
const now = new Date('2026-12-17T01:10:00Z')

assert.equal(rainArrival([0, 0, 0]), '无')
assert.equal(rainArrival([0.2, 0, 0]), '现在')
assert.equal(rainArrival([0, 0, 0, 1]), '15分后')

const dry = readTwoHourPrecip({
  summary: '未来两小时不会下雨',
  minutely: Array.from({ length: 24 }, (_, index) => ({ precip: '0', fxTime: String(index) })),
})
assert.ok(dry)
assert.equal(dry.values.length, 24)
assert.equal(dry.values.some((value) => value > 0), false)
assert.equal(dry.bars.every((bar) => bar === 0), true)

const wetValues = Array.from({ length: 24 }, () => 0)
wetValues[11] = 1.5
wetValues[12] = 0.5
const wet = readTwoHourPrecip({ summary: '未来两小时有雨', minutely: wetValues.map((precip) => ({ precip: String(precip) })) })
assert.ok(wet)
assert.equal(wet.bars[11], 1)
assert.equal(wet.bars[12], 0.5 / 1.5)
assert.equal(rainArrival(wet.values), '55分后')

const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map((hour) => ({
  fxTime: `2026-12-17T${String(hour).padStart(2, '0')}:00+08:00`,
  icon: hour === 12 ? '101' : hour === 18 ? '104' : '100',
  temp: String(20 + (hour % 3)),
}))
const hourly = readHourColumns({ hourly: hours }, now.getTime(), 6, 18)
assert.deepEqual(hourly.map((item) => item.label), ['9时', '12时', '15时', '18时'])
assert.deepEqual(hourly.map((item) => item.code), [100, 101, 100, 104])
assert.equal(hourly[0].tod, 'day')
assert.equal(hourly[3].tod, 'night')

const short = readHourColumns(
  {
    hourly: [21, 22, 23].map((hour) => ({
      fxTime: `2026-12-17T${hour}:00+08:00`,
      icon: '150',
      temp: '8',
    })),
  },
  Date.parse('2026-12-17T20:40:00+08:00'),
  6,
  18,
)
assert.deepEqual(short.map((item) => item.label), ['21时', '22时', '23时'])

const daily = readDayColumns(
  {
    daily: [
      { fxDate: '2026-12-16', iconDay: '100', tempMax: '1', tempMin: '0' },
      { fxDate: '2026-12-17', iconDay: '100', tempMax: '26', tempMin: '14' },
      { fxDate: '2026-12-18', iconDay: '101', tempMax: '24', tempMin: '13' },
      { fxDate: '2026-12-19', iconDay: '104', tempMax: '23', tempMin: '12' },
      { fxDate: '2026-12-20', iconDay: '305', tempMax: '22', tempMin: '11' },
      { fxDate: '2026-12-21', iconDay: '100', tempMax: '21', tempMin: '10' },
    ],
  },
  '20261217',
)
assert.deepEqual(daily.map((item) => item.label), ['今天', '明天', '周六', '周日'])
assert.deepEqual(daily.map((item) => item.high), ['26°', '24°', '23°', '22°'])
assert.equal(daily[2].code, 104)

const cache: StoredForecastCache = {
  v: 1,
  cityId: '101010100',
  hourly: {
    fetchedAt: now.getTime(),
    data: {
      hourly: [
        {
          fxTime: '2026-12-17T09:00+08:00',
          icon: '100',
          temp: '18',
          windSpeed: '9',
          humidity: '48',
          pop: '20',
        },
      ],
    },
  },
  air: {
    fetchedAt: now.getTime(),
    data: { indexes: [{ code: 'cn-mee', aqi: 44, category: '优', primaryPollutant: { code: 'pm2.5' } }] },
  },
  minutely: {
    fetchedAt: now.getTime(),
    data: { summary: '大约一小时后有雨', minutely: wetValues.map((precip) => ({ precip: String(precip) })) },
  },
  daily: {
    fetchedAt: now.getTime(),
    data: {
      daily: [
        { fxDate: '2026-12-17', iconDay: '100', tempMax: '22', tempMin: '11', sunrise: '06:52', sunset: '17:00' },
      ],
    },
  },
}

const model = readCorner(cache, city, now)
assert.equal(model.raining, true)
assert.equal(model.precip?.summary, '大约一小时后有雨')
assert.equal(model.precip?.bars.length, 24)
assert.deepEqual(
  model.today.map((item) => [item.label, item.value, item.icon]),
  [
    ['降雨', '55分后', 'cloud.drizzle.fill'],
    ['风', '9km/h', 'wind'],
    ['湿度', '48%', 'humidity.fill'],
    ['AQI', '44', 'aqi.low'],
  ],
)

const clear = readCorner(
  { ...cache, minutely: { fetchedAt: now.getTime(), data: { summary: '无雨', minutely: [{ precip: '0' }] } } },
  city,
  now,
)
assert.equal(clear.raining, false)
assert.equal(clear.today[0].value, '无')
assert.equal(clear.today[0].icon, 'current')

const named = readCorner(
  {
    v: 1,
    cityId: '101010100',
    air: {
      fetchedAt: now.getTime(),
      data: { indexes: [{ code: 'custom', name: 'PM2.5', aqi: 15, category: '良' }] },
    },
  },
  city,
  now,
)
assert.equal(named.today[3].label, 'PM2.5')
assert.equal(named.today[3].value, '15')
assert.equal(named.today[0].icon, 'current')

const imperial = readCorner(cache, city, now, 'imperial')
assert.equal(imperial.today[1].value, '6mile/h')
assert.equal(imperial.hourly[0].temp, '64°')
assert.equal(imperial.daily[0].high, '72°')
assert.equal(imperial.daily[0].low, '52°')

console.log('weather corner ok')
