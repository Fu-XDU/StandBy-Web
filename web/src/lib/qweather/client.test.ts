import assert from 'node:assert/strict'
import { QWeather, QWeatherError } from './client'

const location = {
  name: '东城',
  id: '101011600',
  lat: '39.91755',
  lon: '116.41876',
  adm2: '北京',
  adm1: '北京市',
  country: '中国',
  tz: 'Asia/Shanghai',
  utcOffset: '+08:00',
  isDst: '0',
  type: 'city',
  rank: '35',
  fxLink: 'https://www.qweather.com/weather/dongcheng-101011600.html',
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const calls: { url: string; apiKey: string; authorization: string }[] = []

const fetchImpl: typeof fetch = async (input, init) => {
  const url = String(input)
  const headers = new Headers(init?.headers)
  calls.push({
    url,
    apiKey: headers.get('X-QW-Api-Key') ?? '',
    authorization: headers.get('Authorization') ?? '',
  })
  if (url.includes('location=bad')) {
    return jsonResponse(400, {
      error: {
        status: 400,
        type: 'https://dev.qweather.com/docs/resource/error-code/#no-such-location',
        title: 'No such location',
        detail: 'Location not found.',
        invalidParams: ['location'],
      },
    })
  }
  if (url.includes('location=code')) {
    return jsonResponse(200, { code: '401' })
  }
  if (url.includes('/airquality/')) {
    return jsonResponse(200, { metadata: { tag: 'air-tag' }, indexes: [], pollutants: [] })
  }
  return jsonResponse(200, { code: '200', location: [location] })
}

const client = new QWeather({
  host: 'abc.qweatherapi.com',
  key: () => Promise.resolve('test-key'),
  fetch: fetchImpl,
})

const found = await client.geo.cityLookup({ location: '116.41,39.92', range: 'cn', number: 1 })
assert.equal(found.location[0]?.id, '101011600')
assert.equal(calls[0]?.apiKey, 'test-key')
assert.equal(calls[0]?.authorization, '')
assert.equal(
  calls[0]?.url,
  'https://abc.qweatherapi.com/geo/v2/city/lookup?location=116.41%2C39.92&range=cn&number=1',
)

await assert.rejects(
  () => client.geo.cityLookup({ location: 'bad' }),
  (error: unknown) => {
    assert.ok(error instanceof QWeatherError)
    assert.equal(error.httpStatus, 400)
    assert.equal(error.title, 'No such location')
    assert.deepEqual(error.invalidParams, ['location'])
    return true
  },
)

const call = <T>(fn: () => T) => Promise.resolve().then(fn)

await assert.rejects(() => call(() => client.geo.cityLookup({ location: 'code' })), QWeatherError)
await assert.rejects(() => call(() => client.geo.cityLookup({ location: '  ' })), /缺少 location/)
await assert.rejects(() => call(() => client.geo.cityLookup({ location: '北京', number: 0 })), /number/)

function lastUrl(): string {
  const url = calls.at(-1)?.url
  assert.ok(url)
  return url
}

await client.weather.hourly({ hours: '24h', location: '101010100', lang: 'zh' })
assert.equal(lastUrl(), 'https://abc.qweatherapi.com/v7/weather/24h?location=101010100&lang=zh')

await client.weather.daily({ days: '7d', location: '101010100' })
assert.equal(lastUrl(), 'https://abc.qweatherapi.com/v7/weather/7d?location=101010100')

await client.minutely.precipitation({ location: '116.41,39.92' })
assert.equal(lastUrl(), 'https://abc.qweatherapi.com/v7/minutely/5m?location=116.41%2C39.92')

const air = await client.air.current({ latitude: 39.9234, longitude: 116.41, lang: 'zh' })
assert.equal(air.metadata.tag, 'air-tag')
assert.equal(lastUrl(), 'https://abc.qweatherapi.com/airquality/v1/current/39.92/116.41?lang=zh')

await client.astronomy.sun({ location: '101010100', date: '20200531' })
assert.equal(lastUrl(), 'https://abc.qweatherapi.com/v7/astronomy/sun?location=101010100&date=20200531')

await client.astronomy.moon({ location: '101010100', date: '20200531', lang: 'zh' })
assert.equal(lastUrl(), 'https://abc.qweatherapi.com/v7/astronomy/moon?location=101010100&date=20200531&lang=zh')

await client.astronomy.solarElevation({
  location: '116.41,39.92',
  date: '20200531',
  time: '1230',
  tz: '0800',
  alt: 43,
})
assert.equal(
  lastUrl(),
  'https://abc.qweatherapi.com/v7/astronomy/solar-elevation-angle?location=116.41%2C39.92&date=20200531&time=1230&tz=0800&alt=43',
)

await assert.rejects(
  () => call(() => client.weather.hourly({ hours: '1h' as '24h', location: '101010100' })),
  /hours/,
)
await assert.rejects(
  () => call(() => client.weather.daily({ days: '1d' as '3d', location: '101010100' })),
  /days/,
)
await assert.rejects(() => call(() => client.minutely.precipitation({ location: '101010100' })), /经度,纬度/)
await assert.rejects(() => call(() => client.air.current({ latitude: 91, longitude: 116.41 })), /纬度/)
await assert.rejects(() => call(() => client.astronomy.sun({ location: '101010100', date: '2020-05-31' })), /yyyyMMdd/)
await assert.rejects(
  () => call(() => client.astronomy.solarElevation({ location: '北京', date: '20200531', time: '1230', tz: '0800', alt: 0 })),
  /经度,纬度/,
)
await assert.rejects(
  () =>
    call(() =>
      client.astronomy.solarElevation({ location: '116.41,39.92', date: '20200531', time: '2460', tz: '-0530', alt: 0 }),
    ),
  /HHmm/,
)

const originalFetch = globalThis.fetch
globalThis.fetch = function nativeFetch(this: unknown, input: RequestInfo | URL) {
  if (this !== undefined && this !== globalThis) {
    throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation")
  }
  return Promise.resolve(
    new Response(JSON.stringify({ code: '200', hourly: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
} as typeof fetch
try {
  const direct = new QWeather({ host: 'abc.qweatherapi.com', key: 'test-key' })
  await direct.weather.hourly({ hours: '24h', location: '101010100' })
} finally {
  globalThis.fetch = originalFetch
}

console.log('qweather client ok')
