import assert from 'node:assert/strict'
import {
  FORECAST_TTL_MS,
  cityLocalDate,
  forecastRefreshDelay,
  isForecastFresh,
  parseForecastCache,
} from './weatherForecastCache'

const now = Date.parse('2026-12-16T12:00:00Z')

assert.equal(isForecastFresh(undefined, 'hourly', now), false)
assert.equal(isForecastFresh({ fetchedAt: now - FORECAST_TTL_MS.hourly + 1, data: {} }, 'hourly', now), true)
assert.equal(isForecastFresh({ fetchedAt: now - FORECAST_TTL_MS.hourly, data: {} }, 'hourly', now), false)
assert.equal(isForecastFresh({ fetchedAt: now - 60_000, data: {} }, 'minutely', now), true)
assert.equal(isForecastFresh({ fetchedAt: now - FORECAST_TTL_MS.minutely, data: {} }, 'minutely', now), false)

assert.equal(
  isForecastFresh({ fetchedAt: now, data: {}, date: '20261216' }, 'sun', now, '20261216'),
  true,
)
assert.equal(
  isForecastFresh({ fetchedAt: now, data: {}, date: '20261215' }, 'moon', now, '20261216'),
  false,
)

assert.equal(cityLocalDate({ tz: 'Asia/Shanghai' }, new Date('2026-12-16T15:59:00Z')), '20261216')
assert.equal(cityLocalDate({ tz: 'Asia/Shanghai' }, new Date('2026-12-16T16:00:00Z')), '20261217')
assert.equal(cityLocalDate({ tz: 'Not/AZone', utcOffset: '+08:00' }, new Date('2026-12-16T16:00:00Z')), '20261217')
assert.equal(cityLocalDate({ utcOffset: '-05:30' }, new Date('2026-12-16T05:00:00Z')), '20261215')

const fresh = parseForecastCache({
  v: 1,
  cityId: '101010100',
  hourly: { fetchedAt: now, data: { code: '200' } },
  sun: { fetchedAt: now, data: { code: '200' }, date: '20261216' },
  minutely: { fetchedAt: 'nope', data: {} },
})
assert.equal(fresh?.cityId, '101010100')
assert.equal(fresh?.hourly?.fetchedAt, now)
assert.equal(fresh?.sun?.date, '20261216')
assert.equal(fresh?.minutely, undefined)
assert.equal(parseForecastCache({ v: 2, cityId: '101010100' }), null)
assert.equal(parseForecastCache(null), null)

assert.equal(forecastRefreshDelay(null, now, '20261216'), 0)
assert.equal(
  forecastRefreshDelay(
    { v: 1, cityId: '101010100', hourly: { fetchedAt: now - 10 * 60_000, data: {} } },
    now,
    '20261216',
  ),
  0,
)
assert.equal(
  forecastRefreshDelay(
    {
      v: 1,
      cityId: '101010100',
      hourly: { fetchedAt: now, data: {} },
      daily: { fetchedAt: now, data: {} },
      minutely: { fetchedAt: now - 60_000, data: {} },
      air: { fetchedAt: now, data: {} },
      sun: { fetchedAt: now, data: {}, date: '20261216' },
      moon: { fetchedAt: now, data: {}, date: '20261216' },
    },
    now,
    '20261216',
  ),
  FORECAST_TTL_MS.minutely - 60_000,
)
assert.equal(
  forecastRefreshDelay(null, now, '20261216', {
    blocked: ['hourly', 'daily', 'minutely', 'air', 'sun', 'moon'],
  }),
  null,
)

// 按需拉取：只关心 kinds 里的项，未请求的项不触发刷新
assert.equal(forecastRefreshDelay(null, now, '20261216', { kinds: [] }), null)
assert.equal(
  forecastRefreshDelay(
    {
      v: 1,
      cityId: '101010100',
      hourly: { fetchedAt: now - 10 * 60_000, data: {} },
    },
    now,
    '20261216',
    { kinds: ['hourly'] },
  ),
  FORECAST_TTL_MS.hourly - 10 * 60_000,
)
assert.equal(
  forecastRefreshDelay(
    {
      v: 1,
      cityId: '101010100',
      hourly: { fetchedAt: now, data: {} },
    },
    now,
    '20261216',
    { kinds: ['hourly', 'air'] },
  ),
  0,
)

console.log('weather forecast cache ok')
