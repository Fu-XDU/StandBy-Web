import { airCurrent, type AirCurrentQuery, type AirCurrentResponse } from './air/current'
import { moonPhase, type MoonQuery, type MoonResponse } from './astronomy/moon'
import { solarElevation, type SolarElevationQuery, type SolarElevationResponse } from './astronomy/solarElevation'
import { sunriseSunset, type SunriseSunsetQuery, type SunriseSunsetResponse } from './astronomy/sun'
import { QWeatherError, errorFromResponse } from './error'
import { cityLookup, type CityLookupQuery, type CityLookupResponse } from './geo/cityLookup'
import { minutelyPrecipitation, type MinutelyPrecipitationQuery, type MinutelyPrecipitationResponse } from './minutely/precipitation'
import { dailyForecast, type DailyForecastQuery, type DailyForecastResponse } from './weather/daily'
import { hourlyForecast, type HourlyForecastQuery, type HourlyForecastResponse } from './weather/hourly'

export type { CityLookupQuery, CityLookupResponse, CityLocation } from './geo/cityLookup'
export { QWeatherError } from './error'

/** 查询参数。空值不会写进 URL。 */
export type QueryValue = string | number | boolean | null | undefined

/**
 * 各接口模块使用的请求函数。
 * 新增接口时只调用它，不要自己拼 Host 和 API KEY。
 */
export type QWeatherRequest = <T>(path: string, query?: Record<string, QueryValue>) => Promise<T>

export interface QWeatherOptions {
  /** 控制台分配的 API Host，例如 `https://abcxyz.qweatherapi.com` */
  host: string
  /** API KEY。传入函数时，每次请求现取，方便更换。 */
  key: string | (() => string | Promise<string>)
  /** 默认为全局 fetch，测试或走代理时替换 */
  fetch?: typeof fetch
}

/**
 * 和风天气 API 客户端。
 *
 * ```ts
 * const weather = new QWeather({ host, key })
 * const cities = await weather.geo.cityLookup({ location: '北京' })
 * const hours = await weather.weather.hourly({ hours: '24h', location: cities.location[0].id })
 * ```
 *
 * 增加一个接口：在对应目录写查询/返回类型，并用 `request` 发 GET；
 * 再在下面的命名空间里挂上这个函数。传输、鉴权和错误处理不用改。
 */
export class QWeather {
  readonly geo: {
    cityLookup: (query: CityLookupQuery) => Promise<CityLookupResponse>
  }

  readonly weather: {
    hourly: (query: HourlyForecastQuery) => Promise<HourlyForecastResponse>
    daily: (query: DailyForecastQuery) => Promise<DailyForecastResponse>
  }

  readonly minutely: {
    precipitation: (query: MinutelyPrecipitationQuery) => Promise<MinutelyPrecipitationResponse>
  }

  readonly air: {
    current: (query: AirCurrentQuery) => Promise<AirCurrentResponse>
  }

  readonly astronomy: {
    sun: (query: SunriseSunsetQuery) => Promise<SunriseSunsetResponse>
    moon: (query: MoonQuery) => Promise<MoonResponse>
    solarElevation: (query: SolarElevationQuery) => Promise<SolarElevationResponse>
  }

  private readonly host: string
  private readonly key: QWeatherOptions['key']
  private readonly fetchImpl: typeof fetch

  constructor(options: QWeatherOptions) {
    this.host = normalizeHost(options.host)
    this.key = options.key
    // 浏览器里的 fetch 必须作为函数直接调用。存成 this.fetchImpl 再调用会丢掉 this，抛出 Illegal invocation，请求不会发出。
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init))
    const request: QWeatherRequest = (path, query) => this.request(path, query)
    this.geo = {
      cityLookup: (query) => cityLookup(request, query),
    }
    this.weather = {
      hourly: (query) => hourlyForecast(request, query),
      daily: (query) => dailyForecast(request, query),
    }
    this.minutely = {
      precipitation: (query) => minutelyPrecipitation(request, query),
    }
    this.air = {
      current: (query) => airCurrent(request, query),
    }
    this.astronomy = {
      sun: (query) => sunriseSunset(request, query),
      moon: (query) => moonPhase(request, query),
      solarElevation: (query) => solarElevation(request, query),
    }
  }

  async request<T>(path: string, query?: Record<string, QueryValue>): Promise<T> {
    const key = await resolveKey(this.key)
    const url = buildUrl(this.host, path, query)
    const response = await this.fetchImpl(url, {
      method: 'GET',
      headers: {
        'X-QW-Api-Key': key,
        Accept: 'application/json',
      },
    })
    if (!response.ok) throw await errorFromResponse(response)

    const body = (await response.json()) as T & { code?: string }
    if (typeof body?.code === 'string' && body.code !== '200') {
      throw new QWeatherError({
        httpStatus: response.status,
        title: '和风天气请求失败',
        detail: `业务状态码 ${body.code}`,
        code: body.code,
      })
    }
    return body
  }
}

function normalizeHost(host: string): string {
  const trimmed = host.trim()
  if (!trimmed) throw new Error('缺少和风 API Host')
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  return withScheme.replace(/\/+$/, '')
}

async function resolveKey(key: QWeatherOptions['key']): Promise<string> {
  const value = typeof key === 'function' ? await key() : key
  const trimmed = value.trim()
  if (!trimmed) throw new Error('缺少和风 API KEY')
  return trimmed
}

function buildUrl(host: string, path: string, query?: Record<string, QueryValue>): string {
  const rel = path.startsWith('/') ? path.slice(1) : path
  const url = new URL(rel, `${host}/`)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue
      url.searchParams.set(key, String(value))
    }
  }
  return url.toString()
}
