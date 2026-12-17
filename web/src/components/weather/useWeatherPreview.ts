import { computed, inject, nextTick, onBeforeUnmount, provide, reactive, ref, watch, type InjectionKey } from 'vue'
import { weatherForecast } from '@/composables/useWeatherForecast'
import { useWeatherSettings } from '@/composables/useWeatherSettings'
import { readApiWeather } from './apiWeather'
import { SCENES, isSceneKey, isTimeOfDay } from './conditions'
import { DEFAULT_WEATHER_PARAMS, POLLUTANT_OPTIONS, moonIlluminationOf, moonPhaseIndex, weatherTodFor } from './params'
import { QWEATHER_BY_CODE, qweatherCodeForScene, qweatherScene } from './qweather'
import type { SceneKey, TimeOfDay } from './types'
import { buildWeatherView, type WeatherView } from './view'

/** 开发面板读写的预览状态。字段都是普通值，改它们会更新 view。 */
export interface WeatherPreview {
  code: number
  scene: SceneKey
  tod: TimeOfDay
  coverPct: number
  heightPct: number
  windSpeed: number
  wind360: number
  temp: number
  humidity: number
  pop: number
  precip: number
  aqi: number
  pollutant: string
  timeH: number
  sunriseH: number
  sunsetH: number
  moonriseH: number
  moonsetH: number
  moonIndex: number
  rainbowOn: boolean
  defaultCoverPct: number
  precipPct: number | null
  rainbowPossible: boolean
  moonPhase: number
  moonIllumPct: number
  /** 接口给出的月亮照明度百分比。为 null 时按月相推算 */
  moonIllum: number | null
  view: WeatherView
  selectCode: () => void
  selectTod: (tod: TimeOfDay) => void
  /** 把已缓存的和风预报写进预览。没有可用字段时返回 null */
  applyApiWeather: () => string | null
  /**
   * 为 true 时天气时钟显示系统时间。
   * 拖动时间滑块后变为 false，时钟改显示滑块时间。
   */
  clockLive: boolean
  /** 用户手动改时间：停止跟随系统时钟 */
  holdClock: () => void
}

const previewKey: InjectionKey<WeatherPreview> = Symbol('weather-preview')

function readNumber(key: string, fallback: number, min: number, max: number): number {
  const raw = new URLSearchParams(window.location.search).get(key)
  const n = raw === null ? NaN : Number(raw)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

function readPercent(key: string, fallback: number): number {
  return Math.round(readNumber(key, fallback, 0, 100))
}

function readOptionalNumber(key: string, min: number, max: number): number | null {
  const raw = new URLSearchParams(window.location.search).get(key)
  if (raw == null || raw.trim() === '') return null
  const n = Number(raw)
  if (!Number.isFinite(n)) return null
  return Math.min(max, Math.max(min, n))
}

function readInitial(): { code: number; scene: SceneKey; tod: TimeOfDay } {
  const params = new URLSearchParams(window.location.search)
  const rawCode = params.get('code')
  const rawWeather = params.get('weather')
  const rawTod = params.get('tod')

  let code = 399
  if (rawCode !== null && QWEATHER_BY_CODE[Number(rawCode)]) code = Number(rawCode)

  let scene = qweatherScene(code)
  if (rawWeather !== null && isSceneKey(rawWeather)) {
    scene = rawWeather
    if (rawCode === null) code = qweatherCodeForScene(scene)
  }

  const hour = new Date().getHours()
  const tod: TimeOfDay =
    rawTod !== null && isTimeOfDay(rawTod) ? rawTod : hour >= 6 && hour < 18 ? 'day' : 'night'

  return { code, scene, tod }
}

function putNum(url: URL, key: string, value: number, def: number, digits: number): void {
  const f = 10 ** digits
  const rounded = Math.round(value * f) / f
  if (Math.abs(rounded - def) > 1e-9) url.searchParams.set(key, String(rounded))
  else url.searchParams.delete(key)
}

/**
 * 用 URL 和开发面板模拟一份天气视图，并提供给同页的面板。
 * 「应用API天气」把已缓存的和风预报写进这些字段，画面随之更新。
 * 预报缓存一有可用结果，就自动走这一次，不用再按开发面板上的按钮。
 */
export function useWeatherPreview(): WeatherPreview {
  const initial = readInitial()
  const code = ref(initial.code)
  const scene = ref<SceneKey>(initial.scene)
  const tod = ref<TimeOfDay>(initial.tod)

  const defaultCoverPct = computed(() => {
    const item = QWEATHER_BY_CODE[code.value]
    if (item?.scene === scene.value && item.coverPct != null) return item.coverPct
    return Math.round(SCENES[scene.value][tod.value].vfx.cover * 100)
  })
  const coverPct = ref(readPercent('cover', defaultCoverPct.value))
  const heightPct = ref(readPercent('height', 50))

  const windSpeed = ref(readNumber('wind', DEFAULT_WEATHER_PARAMS.windSpeed, 0, 60))
  const wind360 = ref(readNumber('winddir', DEFAULT_WEATHER_PARAMS.wind360, 0, 360))
  const temp = ref(readNumber('temp', DEFAULT_WEATHER_PARAMS.temp, -30, 50))
  const humidity = ref(readNumber('hum', DEFAULT_WEATHER_PARAMS.humidity, 0, 100))
  const pop = ref(readNumber('pop', DEFAULT_WEATHER_PARAMS.pop, 0, 100))
  const precip = ref(readNumber('precip', DEFAULT_WEATHER_PARAMS.precip, 0, 20))
  const aqi = ref(readNumber('aqi', DEFAULT_WEATHER_PARAMS.aqi ?? 30, 0, 500))
  const pollutant = ref(
    POLLUTANT_OPTIONS.some((p) => p.code === new URLSearchParams(window.location.search).get('poll'))
      ? (new URLSearchParams(window.location.search).get('poll') as string)
      : (DEFAULT_WEATHER_PARAMS.pollutant ?? 'pm2p5'),
  )
  const timeH = ref(readNumber('time', initial.tod === 'day' ? 12 : 0, 0, 24))
  const sunriseH = ref(readNumber('sunrise', DEFAULT_WEATHER_PARAMS.sunrise, 0, 12))
  const sunsetH = ref(readNumber('sunset', DEFAULT_WEATHER_PARAMS.sunset, 12, 24))
  const moonriseH = ref(readNumber('moonrise', DEFAULT_WEATHER_PARAMS.moonrise, 0, 24))
  const moonsetH = ref(readNumber('moonset', DEFAULT_WEATHER_PARAMS.moonset, 0, 24))
  const moonIndex = ref(Math.round(readNumber('moon', DEFAULT_WEATHER_PARAMS.moonPhase, 0, 1) * 28) % 28)
  const moonPhase = computed(() => moonIndex.value / 28)
  const moonIllum = ref<number | null>(readOptionalNumber('illum', 0, 100))
  const moonIllumPct = computed(() =>
    moonIllum.value != null ? Math.round(moonIllum.value) : Math.round(moonIlluminationOf(moonPhase.value) * 100),
  )
  const rainbowOn = ref(readNumber('rainbow', 0, 0, 1) >= 1)
  const rainbowPossible = computed(() => (SCENES[scene.value][tod.value].sky.rainbow ?? 0) > 0)
  const precipPct = computed(() => QWEATHER_BY_CODE[code.value]?.precipPct ?? null)

  if (new URLSearchParams(window.location.search).has('time') && !new URLSearchParams(window.location.search).has('tod')) {
    tod.value = weatherTodFor(timeH.value, sunriseH.value, sunsetH.value)
  }

  const view = computed(() =>
    buildWeatherView({
      code: code.value,
      scene: scene.value,
      tod: tod.value,
      coverPct: coverPct.value,
      heightPct: heightPct.value,
      params: {
        windSpeed: windSpeed.value,
        wind360: wind360.value,
        temp: temp.value,
        humidity: humidity.value,
        pop: pop.value,
        precip: precip.value,
        aqi: aqi.value,
        pollutant: pollutant.value,
        time: timeH.value,
        sunrise: sunriseH.value,
        sunset: sunsetH.value,
        moonrise: moonriseH.value,
        moonset: moonsetH.value,
        moonPhase: moonPhase.value,
        moonIllumination: moonIllum.value,
        rainbow: rainbowOn.value,
      },
    }),
  )

  function syncUrl(): void {
    const url = new URL(window.location.href)
    url.searchParams.delete('weather')
    url.searchParams.set('code', String(code.value))
    url.searchParams.set('tod', tod.value)
    if (coverPct.value !== defaultCoverPct.value) url.searchParams.set('cover', String(coverPct.value))
    else url.searchParams.delete('cover')
    if (heightPct.value !== 50) url.searchParams.set('height', String(heightPct.value))
    else url.searchParams.delete('height')
    putNum(url, 'wind', windSpeed.value, DEFAULT_WEATHER_PARAMS.windSpeed, 1)
    putNum(url, 'winddir', wind360.value, DEFAULT_WEATHER_PARAMS.wind360, 0)
    putNum(url, 'temp', temp.value, DEFAULT_WEATHER_PARAMS.temp, 1)
    putNum(url, 'hum', humidity.value, DEFAULT_WEATHER_PARAMS.humidity, 0)
    putNum(url, 'pop', pop.value, DEFAULT_WEATHER_PARAMS.pop, 0)
    putNum(url, 'precip', precip.value, DEFAULT_WEATHER_PARAMS.precip, 2)
    putNum(url, 'aqi', aqi.value, DEFAULT_WEATHER_PARAMS.aqi ?? 30, 0)
    if (pollutant.value !== DEFAULT_WEATHER_PARAMS.pollutant) url.searchParams.set('poll', pollutant.value)
    else url.searchParams.delete('poll')
    if (clockLive.value) url.searchParams.delete('time')
    else putNum(url, 'time', timeH.value, tod.value === 'day' ? 12 : 0, 2)
    putNum(url, 'sunrise', sunriseH.value, DEFAULT_WEATHER_PARAMS.sunrise, 2)
    putNum(url, 'sunset', sunsetH.value, DEFAULT_WEATHER_PARAMS.sunset, 2)
    putNum(url, 'moonrise', moonriseH.value, DEFAULT_WEATHER_PARAMS.moonrise, 2)
    putNum(url, 'moonset', moonsetH.value, DEFAULT_WEATHER_PARAMS.moonset, 2)
    putNum(url, 'moon', moonPhase.value, DEFAULT_WEATHER_PARAMS.moonPhase, 4)
    if (moonIllum.value == null) url.searchParams.delete('illum')
    else putNum(url, 'illum', moonIllum.value, -1, 0)
    if (rainbowOn.value) url.searchParams.set('rainbow', '1')
    else url.searchParams.delete('rainbow')
    history.replaceState(null, '', url)
  }

  function selectCode(): void {
    scene.value = qweatherScene(code.value)
    coverPct.value = defaultCoverPct.value
    heightPct.value = 50
    syncUrl()
  }

  /** 时钟显示系统时间，并让场景里的时间一起走 */
  const clockLive = ref(true)
  let followTimer: number | undefined
  let ignoreUrl = false

  function nowHours(): number {
    const now = new Date()
    return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600
  }

  function stopFollowTimer(): void {
    if (followTimer === undefined) return
    window.clearInterval(followTimer)
    followTimer = undefined
  }

  function syncTimeToNow(): void {
    ignoreUrl = true
    timeH.value = nowHours()
    nextTick(() => {
      ignoreUrl = false
    })
  }

  function followClock(): void {
    clockLive.value = true
    syncTimeToNow()
    syncUrl()
    stopFollowTimer()
    followTimer = window.setInterval(syncTimeToNow, 1000)
  }

  function holdClock(): void {
    const wasLive = clockLive.value
    clockLive.value = false
    stopFollowTimer()
    if (wasLive) syncUrl()
  }

  function selectTod(next: TimeOfDay): void {
    holdClock()
    tod.value = next
    if (next === 'day') {
      const mid = (sunriseH.value + sunsetH.value) / 2
      timeH.value = Math.min(24, Math.max(0, Math.round(mid * 4) / 4))
    } else {
      timeH.value = 0
    }
  }

  const { selectedCity } = useWeatherSettings()

  function applyApiWeather(): string | null {
    const city = selectedCity.value
    const cache = weatherForecast.value
    if (!city || !cache) return null
    const patch = readApiWeather(cache, city, new Date())
    if (!patch) return null

    timeH.value = patch.timeH
    if (patch.sunriseH != null) sunriseH.value = patch.sunriseH
    if (patch.sunsetH != null) sunsetH.value = patch.sunsetH
    if (patch.moonriseH != null) moonriseH.value = patch.moonriseH
    if (patch.moonsetH != null) moonsetH.value = patch.moonsetH
    tod.value = weatherTodFor(timeH.value, sunriseH.value, sunsetH.value)
    if (patch.code != null) {
      code.value = patch.code
      scene.value = qweatherScene(patch.code)
      coverPct.value = patch.cloudPct != null ? patch.cloudPct : defaultCoverPct.value
      heightPct.value = 50
    } else if (patch.cloudPct != null) {
      coverPct.value = patch.cloudPct
    }
    if (patch.windSpeed != null) windSpeed.value = patch.windSpeed
    if (patch.wind360 != null) wind360.value = patch.wind360
    if (patch.temp != null) temp.value = patch.temp
    if (patch.humidity != null) humidity.value = patch.humidity
    if (patch.pop != null) pop.value = patch.pop
    if (patch.precip != null) precip.value = patch.precip
    if (patch.aqi != null) aqi.value = patch.aqi
    if (patch.pollutant != null) pollutant.value = patch.pollutant
    if (patch.moonPhase != null) {
      moonIndex.value = moonPhaseIndex(patch.moonPhase)
      moonIllum.value = patch.moonIllumination ?? null
    }
    followClock()
    return patch.summary
  }

  watch(weatherForecast, () => {
    applyApiWeather()
  }, { immediate: true })

  watch([timeH, sunriseH, sunsetH], () => {
    const next = weatherTodFor(timeH.value, sunriseH.value, sunsetH.value)
    if (tod.value !== next) tod.value = next
  })

  watch(
    [
      code,
      tod,
      coverPct,
      heightPct,
      windSpeed,
      wind360,
      temp,
      humidity,
      pop,
      precip,
      aqi,
      pollutant,
      timeH,
      sunriseH,
      sunsetH,
      moonriseH,
      moonsetH,
      moonIndex,
      moonIllum,
      rainbowOn,
    ],
    () => {
      if (ignoreUrl) return
      syncUrl()
    },
  )

  onBeforeUnmount(() => {
    stopFollowTimer()
  })

  const api = reactive({
    code,
    scene,
    tod,
    coverPct,
    heightPct,
    windSpeed,
    wind360,
    temp,
    humidity,
    pop,
    precip,
    aqi,
    pollutant,
    timeH,
    sunriseH,
    sunsetH,
    moonriseH,
    moonsetH,
    moonIndex,
    rainbowOn,
    defaultCoverPct,
    precipPct,
    rainbowPossible,
    moonPhase,
    moonIllumPct,
    moonIllum,
    view,
    selectCode,
    selectTod,
    applyApiWeather,
    clockLive,
    holdClock,
  }) as WeatherPreview

  provide(previewKey, api)
  return api
}

/** 开发面板读取时钟页提供的预览状态 */
export function useWeatherPreviewState(): WeatherPreview {
  const api = inject(previewKey)
  if (!api) throw new Error('天气开发面板需要放在天气时钟里')
  return api
}
