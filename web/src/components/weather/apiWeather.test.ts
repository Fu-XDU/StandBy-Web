import assert from 'node:assert/strict'
import { setLocale } from '../../i18n'
import { readApiWeather, cityLocalHour } from './apiWeather'
import type { StoredForecastCache } from '../../lib/weatherForecastCache'

setLocale('zh-CN')

const city = { tz: 'Asia/Shanghai', utcOffset: '+08:00', id: '101010100' }
const now = new Date('2026-12-16T13:20:00Z')

assert.equal(cityLocalHour(city, now), 21 + 20 / 60)
assert.equal(cityLocalHour({ tz: 'Not/AZone', utcOffset: '+08:00' }, now), 21 + 20 / 60)

const cache: StoredForecastCache = {
  v: 1,
  cityId: '101010100',
  hourly: {
    fetchedAt: now.getTime(),
    data: {
      hourly: [
        {
          fxTime: '2026-12-16T22:00+08:00',
          icon: '100',
          temp: '1',
          cloud: '1',
          windSpeed: '1',
          wind360: '1',
          humidity: '1',
          pop: '1',
          precip: '0',
        },
        {
          fxTime: '2026-12-16T21:00+08:00',
          icon: '150',
          temp: '3.2',
          cloud: '12',
          windSpeed: '15.6',
          wind360: '315',
          humidity: '80',
          pop: '',
          precip: '30',
        },
      ],
    },
  },
  daily: {
    fetchedAt: now.getTime(),
    data: {
      daily: [
        {
          fxDate: '2026-12-16',
          iconDay: '305',
          iconNight: '457',
          sunrise: '05:00',
          sunset: '19:00',
          tempMax: '30',
          tempMin: '0',
          cloud: '99',
        },
      ],
    },
  },
  air: {
    fetchedAt: now.getTime(),
    data: {
      indexes: [
        { code: 'us-epa', aqi: 80, category: 'Moderate', primaryPollutant: { code: 'o3' } },
        { code: 'cn-mee', aqi: 46, category: '优', primaryPollutant: { code: 'pm2.5' } },
      ],
    },
  },
  sun: {
    fetchedAt: now.getTime(),
    date: '20261216',
    data: { sunrise: '2026-12-16T06:52+08:00', sunset: '2026-12-16T16:58+08:00' },
  },
  moon: {
    fetchedAt: now.getTime(),
    date: '20261216',
    data: {
      moonrise: '2026-12-16T17:10+08:00',
      moonset: '2026-12-17T06:40+08:00',
      moonPhase: [
        { fxTime: '2026-12-16T22:00+08:00', value: '0.8', illumination: '90' },
        { fxTime: '2026-12-16T18:00+08:00', value: '0.25', illumination: '50' },
      ],
    },
  },
}

const patch = readApiWeather(cache, city, now)
assert.ok(patch)
assert.equal(patch.code, 100)
assert.equal(patch.cloudPct, 12)
assert.equal(patch.temp, 3.2)
assert.equal(patch.windSpeed, 15.6)
assert.equal(patch.wind360, 315)
assert.equal(patch.humidity, 80)
assert.equal(patch.pop, undefined)
assert.equal(patch.precip, 20)
assert.equal(patch.aqi, 46)
assert.equal(patch.pollutant, 'pm2p5')
assert.equal(patch.timeH, 21 + 20 / 60)
assert.equal(patch.sunriseH, 6 + 52 / 60)
assert.equal(patch.sunsetH, 16 + 58 / 60)
assert.equal(patch.moonriseH, 17 + 10 / 60)
assert.equal(patch.moonsetH, 6 + 40 / 60)
assert.equal(patch.moonPhase, 0.25)
assert.equal(patch.moonIllumination, 50)
assert.equal(patch.summary, '晴 · 3℃')

const day = new Date('2026-12-16T02:00:00Z')
const dailyOnly = readApiWeather(
  {
    v: 1,
    cityId: '101010100',
    daily: cache.daily,
  },
  city,
  day,
)
assert.ok(dailyOnly)
assert.equal(dailyOnly.code, 305)
assert.equal(dailyOnly.cloudPct, 99)
assert.equal(dailyOnly.temp, 19.5)
assert.equal(dailyOnly.sunriseH, 5)
assert.equal(dailyOnly.sunsetH, 19)
assert.equal(dailyOnly.summary, '小雨 · 20℃')

const night = readApiWeather(
  { v: 1, cityId: '101010100', daily: cache.daily },
  city,
  now,
)
assert.equal(night?.code, 407)

const airOnly = readApiWeather(
  {
    v: 1,
    cityId: '101010100',
    air: {
      fetchedAt: now.getTime(),
      data: {
        indexes: [
          { code: 'us-epa', aqi: 120, category: 'Unhealthy for Sensitive Groups' },
          { code: 'local', aqi: 88, category: '良', primaryPollutant: { code: 'pm10' } },
        ],
      },
    },
  },
  city,
  now,
)
assert.equal(airOnly?.aqi, 88)
assert.equal(airOnly?.pollutant, 'pm10')
assert.equal(airOnly?.summary, 'AQI 88')

assert.equal(readApiWeather({ v: 1, cityId: '101010100' }, city, now), null)

const future = readApiWeather(
  {
    v: 1,
    cityId: '101010100',
    hourly: {
      fetchedAt: now.getTime(),
      data: {
        hourly: [{ fxTime: '2026-12-16T22:00+08:00', icon: '305', temp: '9', pop: '40', precip: '1.2' }],
      },
    },
  },
  city,
  now,
)
assert.equal(future?.code, 305)
assert.equal(future?.pop, 40)
assert.equal(future?.precip, 1.2)

const fromDaily = readApiWeather(
  {
    v: 1,
    cityId: '101010100',
    daily: {
      fetchedAt: now.getTime(),
      data: {
        daily: [
          {
            fxDate: '2026-12-16',
            iconNight: '150',
            moonPhase: '上弦月',
            moonPhaseIcon: '802',
            tempMax: '6',
            tempMin: '-2',
          },
        ],
      },
    },
  },
  city,
  now,
)
assert.equal(fromDaily?.moonPhase, 0.25)
assert.equal(fromDaily?.moonIllumination, null)

const fromIcon = readApiWeather(
  {
    v: 1,
    cityId: '101010100',
    moon: {
      fetchedAt: now.getTime(),
      date: '20261216',
      data: {
        moonPhase: [{ fxTime: '2026-12-16T21:00+08:00', icon: 807, name: '残月' }],
      },
    },
    daily: {
      fetchedAt: now.getTime(),
      data: { daily: [{ fxDate: '2026-12-16', moonPhaseIcon: '804', moonPhase: '满月' }] },
    },
  },
  city,
  now,
)
assert.equal(fromIcon?.moonPhase, 0.875)

console.log('api weather ok')
