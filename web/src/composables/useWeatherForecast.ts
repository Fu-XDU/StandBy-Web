import { shallowRef, watch } from 'vue'
import { QWeather, QWeatherError, type CityLocation } from '@/lib/qweather'
import { coordinate } from '@/lib/qweather/common'
import {
  FORECAST_KINDS,
  FORECAST_RETRY_MS,
  WEATHER_FORECAST_CACHE_KEY,
  cityLocalDate,
  forecastRefreshDelay,
  isDatedForecast,
  isForecastFresh,
  parseForecastCache,
  type ForecastCacheEntry,
  type ForecastKind,
  type StoredForecastCache,
} from '@/lib/weatherForecastCache'
import { useWeatherSettings } from '@/composables/useWeatherSettings'
import { locale, qweatherLang } from '@/i18n'

/** 逐小时预报取 24 小时，每日预报取 7 天。这两档是城市预报的常用范围。 */
const HOURLY_HOURS = '24h'
const DAILY_DAYS = '7d'

const { credentialReady, selectedCity, readStoredCredential } = useWeatherSettings()

/** 当前城市的缓存。城市对不上时是 null，磁盘上仍保留上一份，直到新结果写入。 */
export const weatherForecast = shallowRef<StoredForecastCache | null>(null)

let started = false
let generation = 0
let timer = 0
let stateCityId = ''
const blocked = new Set<ForecastKind>()
const retryAt = new Map<ForecastKind, number>()

export function startWeatherForecast() {
  if (started) return
  started = true
  watch([credentialReady, selectedCity, locale], () => {
    window.clearTimeout(timer)
    void refresh()
  }, { immediate: true })
}

async function refresh() {
  const gen = ++generation
  window.clearTimeout(timer)
  const city = selectedCity.value
  if (!credentialReady.value || !city) return

  const credential = readStoredCredential()
  if (!credential || gen !== generation || selectedCity.value?.id !== city.id) return

  const lang = qweatherLang()
  const stateKey = `${city.id}:${lang}`
  if (stateCityId !== stateKey) {
    stateCityId = stateKey
    blocked.clear()
    retryAt.clear()
  }

  const now = Date.now()
  const date = cityLocalDate(city, new Date(now))
  let cache = cacheFor(city.id)
  weatherForecast.value = cache
  const due = FORECAST_KINDS.filter((kind) => shouldFetch(cache, kind, now, date))
  if (due.length) {
    const client = new QWeather({ host: credential.host, key: credential.key })
    await Promise.all(due.map(async (kind) => {
      try {
        const data = await requestKind(client, city, kind, date)
        if (gen !== generation || selectedCity.value?.id !== city.id) return
        const entry: ForecastCacheEntry = { fetchedAt: Date.now(), data }
        if (isDatedForecast(kind)) entry.date = date
        cache = { ...cache, lang: qweatherLang(), [kind]: entry }
        retryAt.delete(kind)
        publish(cache)
      } catch (error) {
        if (gen !== generation || selectedCity.value?.id !== city.id) return
        if (retryable(error)) retryAt.set(kind, Date.now() + FORECAST_RETRY_MS)
        else blocked.add(kind)
      }
    }))
  }

  if (gen !== generation || selectedCity.value?.id !== city.id || !credentialReady.value) return
  const delay = forecastRefreshDelay(cache, Date.now(), cityLocalDate(city), {
    blocked,
    retryAt: Object.fromEntries(retryAt),
  })
  if (delay == null) return
  timer = window.setTimeout(() => {
    void refresh()
  }, Math.max(delay, 1000))
}

function cacheLang(cache: StoredForecastCache | null | undefined): string {
  return cache?.lang ?? 'zh'
}

function shouldFetch(cache: StoredForecastCache, kind: ForecastKind, now: number, date: string): boolean {
  if (blocked.has(kind)) return false
  const retry = retryAt.get(kind)
  if (retry != null && retry > now) return false
  if (cacheLang(cache) !== qweatherLang()) return true
  const queryDate = isDatedForecast(kind) ? date : undefined
  return !isForecastFresh(cache[kind], kind, now, queryDate)
}

function cacheFor(cityId: string): StoredForecastCache {
  const stored = readCache()
  if (stored?.cityId === cityId) return stored
  return { v: 1, cityId, lang: qweatherLang() }
}

function readCache(): StoredForecastCache | null {
  const raw = localStorage.getItem(WEATHER_FORECAST_CACHE_KEY)
  if (!raw) return null
  try {
    return parseForecastCache(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

function publish(cache: StoredForecastCache) {
  const next = { ...cache, lang: cache.lang ?? qweatherLang() }
  weatherForecast.value = next.cityId === selectedCity.value?.id ? next : weatherForecast.value
  cache = next
  try {
    localStorage.setItem(WEATHER_FORECAST_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // 配额满了就只留这一轮内存里的结果，下次再写。
  }
}

function retryable(error: unknown): boolean {
  return error instanceof QWeatherError || error instanceof TypeError
}

async function requestKind(client: QWeather, city: CityLocation, kind: ForecastKind, date: string) {
  switch (kind) {
    case 'hourly':
      return client.weather.hourly({ hours: HOURLY_HOURS, location: city.id, lang: qweatherLang() })
    case 'daily':
      return client.weather.daily({ days: DAILY_DAYS, location: city.id, lang: qweatherLang() })
    case 'minutely': {
      const point = cityPoint(city)
      if (!point) throw new Error('分钟级降水缺少经纬度')
      return client.minutely.precipitation({ location: point.location, lang: qweatherLang() })
    }
    case 'air': {
      const point = cityPoint(city)
      if (!point) throw new Error('空气质量缺少经纬度')
      return client.air.current({ latitude: point.latitude, longitude: point.longitude, lang: qweatherLang() })
    }
    case 'sun':
      return client.astronomy.sun({ location: city.id, date })
    case 'moon':
      return client.astronomy.moon({ location: city.id, date, lang: qweatherLang() })
  }
}

function cityPoint(city: CityLocation): { latitude: number; longitude: number; location: string } | null {
  const latitude = Number(city.lat)
  const longitude = Number(city.lon)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  try {
    const lat = coordinate(latitude, '纬度', -90, 90)
    const lon = coordinate(longitude, '经度', -180, 180)
    return { latitude: Number(lat), longitude: Number(lon), location: `${lon},${lat}` }
  } catch {
    return null
  }
}
