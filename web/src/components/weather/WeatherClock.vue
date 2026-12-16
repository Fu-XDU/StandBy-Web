<template>
  <div ref="rootEl" class="weather-clock">
    <WeatherBackground
      ref="background"
      :condition="condition"
      :tod="tod"
      :cover="coverPct / 100"
      :cloud-shift="cloudShift"
      :params="weatherParams"
      :active="active"
      contained
    />

    <!-- 开发用：和风天气码 / 昼夜 / 云层 / API 参数手动模拟（仅 DEV 显示） -->
    <div v-if="isDev" class="weather-dev-panel">
      <label class="weather-dev-row">
        <span class="lbl">天气</span>
        <select
          v-model.number="code"
          class="weather-dev-select"
          aria-label="和风天气状况"
          @pointerdown.stop
          @change="onCodeChange"
        >
          <option v-for="item in QWEATHER_CONDITIONS" :key="item.code" :value="item.code">
            {{ item.code }} {{ item.textZh }}
          </option>
        </select>
      </label>
      <div class="weather-dev-switch">
        <button
          v-for="t in TIME_OF_DAY_KEYS"
          :key="t"
          type="button"
          :class="{ on: t === tod }"
          @pointerdown.stop
          @click.stop="selectTod(t)"
        >
          {{ t === 'day' ? '白天' : '夜晚' }}
        </button>
        <span class="weather-dev-scene">{{ condition }} · {{ fmtHour(timeH) }}</span>
      </div>

      <div class="weather-dev-sec">云与降水（cloud / pop / precip）</div>
      <div class="weather-dev-row">
        <span class="lbl">降水强度</span>
        <span class="val weather-dev-precip">{{ precipPct !== null ? `${precipPct}%` : '—' }}</span>
      </div>
      <div class="weather-dev-row">
        <span class="lbl">彩虹</span>
        <button
          type="button"
          class="weather-dev-toggle"
          :class="{ on: rainbowOn }"
          @pointerdown.stop
          @click.stop="rainbowOn = !rainbowOn"
        >
          {{ rainbowOn ? '开' : '关' }}
        </button>
        <span class="weather-dev-hint">{{ rainbowPossible ? '当前场景可显示' : '仅多云/小雨/雨/雨夹雪白天' }}</span>
      </div>
      <div class="weather-dev-row">
        <span class="lbl">流星</span>
        <button
          type="button"
          class="weather-dev-toggle"
          :disabled="!background?.ready"
          @pointerdown.stop
          @click.stop="background?.triggerMeteor()"
        >
          触发流星
        </button>
        <span class="weather-dev-hint">晴夜更明显</span>
      </div>
      <label class="weather-dev-row">
        <span class="lbl">云量</span>
        <input v-model.number="coverPct" type="range" min="0" max="100" step="1" aria-label="云量" @pointerdown.stop />
        <span class="val">{{ coverPct }}%</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">云高</span>
        <input
          v-model.number="heightPct"
          type="range"
          min="0"
          max="100"
          step="1"
          aria-label="云层高度"
          @pointerdown.stop
        />
        <span class="val">{{ heightPct }}%</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">降水概率</span>
        <input v-model.number="pop" type="range" min="0" max="100" step="1" aria-label="降水概率" @pointerdown.stop />
        <span class="val">{{ pop }}%</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">降水量</span>
        <input
          v-model.number="precip"
          type="range"
          min="0"
          max="20"
          step="0.5"
          aria-label="降水量"
          @pointerdown.stop
        />
        <span class="val">{{ precip.toFixed(1) }}mm</span>
      </label>

      <div class="weather-dev-sec">风（windSpeed / wind360）</div>
      <label class="weather-dev-row">
        <span class="lbl">风速</span>
        <input
          v-model.number="windSpeed"
          type="range"
          min="0"
          max="60"
          step="1"
          aria-label="风速"
          @pointerdown.stop
        />
        <span class="val">{{ windSpeed }}km/h</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">风向</span>
        <input
          v-model.number="wind360"
          type="range"
          min="0"
          max="360"
          step="5"
          aria-label="风向"
          @pointerdown.stop
        />
        <span class="val">{{ windDirLabel(wind360) }} {{ wind360 }}°</span>
      </label>

      <div class="weather-dev-sec">气温与空气（temp / humidity / aqi）</div>
      <label class="weather-dev-row">
        <span class="lbl">气温</span>
        <input v-model.number="temp" type="range" min="-30" max="50" step="1" aria-label="气温" @pointerdown.stop />
        <span class="val">{{ temp }}℃</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">湿度</span>
        <input
          v-model.number="humidity"
          type="range"
          min="0"
          max="100"
          step="1"
          aria-label="相对湿度"
          @pointerdown.stop
        />
        <span class="val">{{ humidity }}%</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">AQI</span>
        <input v-model.number="aqi" type="range" min="0" max="500" step="1" aria-label="空气质量指数" @pointerdown.stop />
        <span class="val">{{ aqiLevelLabel(aqi) }} {{ aqi }}</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">首要污染物</span>
        <select v-model="pollutant" class="weather-dev-select" aria-label="首要污染物" @pointerdown.stop>
          <option v-for="p in POLLUTANT_OPTIONS" :key="p.code" :value="p.code">{{ p.label }}</option>
        </select>
      </label>

      <div class="weather-dev-sec">天文（time / sunrise / sunset / moon）</div>
      <label class="weather-dev-row">
        <span class="lbl">时间</span>
        <input
          v-model.number="timeH"
          type="range"
          min="0"
          max="24"
          step="0.25"
          aria-label="当前时间"
          @pointerdown.stop
        />
        <span class="val">{{ fmtHour(timeH) }}</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">日出</span>
        <input
          v-model.number="sunriseH"
          type="range"
          min="0"
          max="12"
          step="0.25"
          aria-label="日出时间"
          @pointerdown.stop
        />
        <span class="val">{{ fmtHour(sunriseH) }}</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">日落</span>
        <input
          v-model.number="sunsetH"
          type="range"
          min="12"
          max="24"
          step="0.25"
          aria-label="日落时间"
          @pointerdown.stop
        />
        <span class="val">{{ fmtHour(sunsetH) }}</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">月升</span>
        <input
          v-model.number="moonriseH"
          type="range"
          min="0"
          max="24"
          step="0.25"
          aria-label="月升时间"
          @pointerdown.stop
        />
        <span class="val">{{ fmtHour(moonriseH) }}</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">月落</span>
        <input
          v-model.number="moonsetH"
          type="range"
          min="0"
          max="24"
          step="0.25"
          aria-label="月落时间"
          @pointerdown.stop
        />
        <span class="val">{{ fmtHour(moonsetH) }}</span>
      </label>
      <label class="weather-dev-row">
        <span class="lbl">月相</span>
        <input v-model.number="moonIndex" type="range" min="0" max="27" step="1" aria-label="月相" @pointerdown.stop />
        <span class="val">{{ moonPhaseName(moonPhase) }} {{ moonIllumPct }}%</span>
      </label>
    </div>
  </div>
</template>

<script lang="ts">
// 调色盘结构与其它时钟样式一致：[渐变起始, 渐变结束, color-0, color-1, color-2, color-3]
export const weatherColors = [
  ['rgb(6,93,166)', 'rgb(57,151,220)', 'rgb(6,93,166)', 'rgb(57,151,220)', 'rgb(6,93,166)', 'rgb(57,151,220)'],
  ['rgb(65,135,225)', 'rgb(135,205,248)', 'rgb(65,135,225)', 'rgb(135,205,248)', 'rgb(65,135,225)', 'rgb(135,205,248)'],
  ['rgb(42,168,188)', 'rgb(102,215,225)', 'rgb(42,168,188)', 'rgb(102,215,225)', 'rgb(42,168,188)', 'rgb(102,215,225)'],
  ['rgb(45,130,95)', 'rgb(110,213,134)', 'rgb(45,130,95)', 'rgb(110,213,134)', 'rgb(45,130,95)', 'rgb(110,213,134)'],
  ['rgb(172,148,44)', 'rgb(243,209,76)', 'rgb(172,148,44)', 'rgb(243,209,76)', 'rgb(172,148,44)', 'rgb(243,209,76)'],
  ['rgb(225,107,26)', 'rgb(245,155,86)', 'rgb(225,107,26)', 'rgb(245,155,86)', 'rgb(225,107,26)', 'rgb(245,155,86)'],
  ['rgb(210,60,104)', 'rgb(245,109,142)', 'rgb(210,60,104)', 'rgb(245,109,142)', 'rgb(210,60,104)', 'rgb(245,109,142)'],
  ['rgb(109,72,223)', 'rgb(165,138,245)', 'rgb(109,72,223)', 'rgb(165,138,245)', 'rgb(109,72,223)', 'rgb(165,138,245)'],
]

export const weatherNightModeColors = ['rgb(148,4,7)', 'rgb(111,26,23)']
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import WeatherBackground from './WeatherBackground.vue'
import { SCENES, TIME_OF_DAY_KEYS, isSceneKey, isTimeOfDay } from './conditions'
import {
  DEFAULT_WEATHER_PARAMS,
  POLLUTANT_OPTIONS,
  aqiLevelLabel,
  fmtHour,
  moonIlluminationOf,
  moonPhaseName,
  weatherTodFor,
  windDirLabel,
} from './params'
import { QWEATHER_BY_CODE, QWEATHER_CONDITIONS, qweatherCodeForScene, qweatherScene } from './qweather'
import type { SceneKey, TimeOfDay, WeatherParams } from './types'

defineProps<{
  digits: string[]
  displayOpacity: (opacity: number) => number
  colonOpacity: number
  brightness: number
  isNightMode: boolean
}>()

const isDev = import.meta.env.DEV
const background = ref<InstanceType<typeof WeatherBackground> | null>(null)

function resolveNumber(key: string, fallback: number, min: number, max: number): number {
  const raw = new URLSearchParams(window.location.search).get(key)
  const n = raw === null ? NaN : Number(raw)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

function resolvePercent(key: string, fallback: number): number {
  return Math.round(resolveNumber(key, fallback, 0, 100))
}

function resolveInitial(): { code: number; scene: SceneKey; tod: TimeOfDay } {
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

const initial = resolveInitial()
const code = ref<number>(initial.code)
const condition = ref<SceneKey>(initial.scene)
const tod = ref<TimeOfDay>(initial.tod)

// 云量 0..100、云高 0..100（50 = 默认位置）；满量程对应 ±320 设计单位平移
const CLOUD_SHIFT_MAX = 320

const defaultCoverPct = computed(() => {
  const item = QWEATHER_BY_CODE[code.value]
  if (item?.scene === condition.value && item.coverPct != null) return item.coverPct
  return Math.round(SCENES[condition.value][tod.value].vfx.cover * 100)
})
const coverPct = ref(resolvePercent('cover', defaultCoverPct.value))
const heightPct = ref(resolvePercent('height', 50))
const cloudShift = computed(() => ((50 - heightPct.value) / 50) * CLOUD_SHIFT_MAX)

// ── 和风 API 字段手动模拟（默认值保持既有画面不变） ──
const windSpeed = ref(resolveNumber('wind', DEFAULT_WEATHER_PARAMS.windSpeed, 0, 60))
const wind360 = ref(resolveNumber('winddir', DEFAULT_WEATHER_PARAMS.wind360, 0, 360))
const temp = ref(resolveNumber('temp', DEFAULT_WEATHER_PARAMS.temp, -30, 50))
const humidity = ref(resolveNumber('hum', DEFAULT_WEATHER_PARAMS.humidity, 0, 100))
const pop = ref(resolveNumber('pop', DEFAULT_WEATHER_PARAMS.pop, 0, 100))
const precip = ref(resolveNumber('precip', DEFAULT_WEATHER_PARAMS.precip, 0, 20))
const aqi = ref(resolveNumber('aqi', DEFAULT_WEATHER_PARAMS.aqi ?? 30, 0, 500))
const pollutant = ref<string>(
  POLLUTANT_OPTIONS.some((p) => p.code === new URLSearchParams(window.location.search).get('poll'))
    ? (new URLSearchParams(window.location.search).get('poll') as string)
    : (DEFAULT_WEATHER_PARAMS.pollutant ?? 'pm2p5'),
)
const timeH = ref(resolveNumber('time', initial.tod === 'day' ? 12 : 0, 0, 24))
const sunriseH = ref(resolveNumber('sunrise', DEFAULT_WEATHER_PARAMS.sunrise, 0, 12))
const sunsetH = ref(resolveNumber('sunset', DEFAULT_WEATHER_PARAMS.sunset, 12, 24))
const moonriseH = ref(resolveNumber('moonrise', DEFAULT_WEATHER_PARAMS.moonrise, 0, 24))
const moonsetH = ref(resolveNumber('moonset', DEFAULT_WEATHER_PARAMS.moonset, 0, 24))
// 月相：内部用 0..27 的 28 档索引（0=新月，14=满月），对 API 输出 0..1 的 moonPhase.value
const moonIndex = ref(Math.round(resolveNumber('moon', DEFAULT_WEATHER_PARAMS.moonPhase, 0, 1) * 28) % 28)
const moonPhase = computed(() => moonIndex.value / 28)
const moonIllumPct = computed(() => Math.round(moonIlluminationOf(moonPhase.value) * 100))
// 彩虹开关默认关闭；仅当当前场景/昼夜的 sky.rainbow > 0 时开启才会显示
const rainbowOn = ref(resolveNumber('rainbow', 0, 0, 1) >= 1)
const rainbowPossible = computed(() => (SCENES[condition.value][tod.value].sky.rainbow ?? 0) > 0)
// 当前天气码的降水强度百分比（大雨 30 / 暴雨 60 / 特大暴雨 90 / 暴雪 85…）
const precipPct = computed(() => QWEATHER_BY_CODE[code.value]?.precipPct ?? null)

// URL 显式给了时间但没给 tod：由时间 + 日出日落推昼夜
if (new URLSearchParams(window.location.search).has('time') && !new URLSearchParams(window.location.search).has('tod')) {
  tod.value = weatherTodFor(timeH.value, sunriseH.value, sunsetH.value)
}

const weatherParams = computed<WeatherParams>(() => ({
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
  moonIllumination: null,
  rainbow: rainbowOn.value,
  precipPct: precipPct.value,
}))

function putNum(url: URL, key: string, value: number, def: number, digits: number): void {
  const f = 10 ** digits
  const rounded = Math.round(value * f) / f
  if (Math.abs(rounded - def) > 1e-9) url.searchParams.set(key, String(rounded))
  else url.searchParams.delete(key)
}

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
  putNum(url, 'time', timeH.value, tod.value === 'day' ? 12 : 0, 2)
  putNum(url, 'sunrise', sunriseH.value, DEFAULT_WEATHER_PARAMS.sunrise, 2)
  putNum(url, 'sunset', sunsetH.value, DEFAULT_WEATHER_PARAMS.sunset, 2)
  putNum(url, 'moonrise', moonriseH.value, DEFAULT_WEATHER_PARAMS.moonrise, 2)
  putNum(url, 'moonset', moonsetH.value, DEFAULT_WEATHER_PARAMS.moonset, 2)
  putNum(url, 'moon', moonPhase.value, DEFAULT_WEATHER_PARAMS.moonPhase, 4)
  if (rainbowOn.value) url.searchParams.set('rainbow', '1')
  else url.searchParams.delete('rainbow')
  history.replaceState(null, '', url)
}

function onCodeChange(): void {
  condition.value = qweatherScene(code.value)
  // 切换场景时云量/云高回到默认值
  coverPct.value = defaultCoverPct.value
  heightPct.value = 50
  syncUrl()
}

// 时间/日出/日落变化时自动推导白天/夜晚
watch([timeH, sunriseH, sunsetH], () => {
  const t = weatherTodFor(timeH.value, sunriseH.value, sunsetH.value)
  if (tod.value !== t) tod.value = t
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
    rainbowOn,
  ],
  () => syncUrl(),
)

function selectTod(t: TimeOfDay): void {
  tod.value = t
  // 跳到该时段的中段：白天正午、夜晚午夜（默认日出 6 / 日落 18 时保持原画面）
  if (t === 'day') {
    const mid = (sunriseH.value + sunsetH.value) / 2
    timeH.value = Math.min(24, Math.max(0, Math.round(mid * 4) / 4))
  } else {
    timeH.value = 0
  }
}

// 只有样式单元格滑动到视口内时才运行 WebGL，其它时钟样式激活时自动暂停
const rootEl = ref<HTMLElement | null>(null)
const active = ref(false)
let observer: IntersectionObserver | null = null

onMounted(() => {
  if (!rootEl.value) return
  if (typeof IntersectionObserver === 'undefined') {
    active.value = true
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      active.value = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio > 0)
    },
    { threshold: 0.01 },
  )
  observer.observe(rootEl.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})
</script>

<style scoped>
.weather-clock {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.weather-dev-panel {
  position: absolute;
  right: 14px;
  top: 14px;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: calc(100% - 28px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 8px 10px;
  border-radius: 12px;
  background: rgba(16, 24, 34, 0.42);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  color: #fff;
}

.weather-dev-panel::-webkit-scrollbar {
  width: 4px;
}

.weather-dev-panel::-webkit-scrollbar-thumb {
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.25);
}

.weather-dev-sec {
  margin-top: 3px;
  font-size: 10px;
  letter-spacing: 0.3px;
  opacity: 0.55;
  white-space: nowrap;
}

.weather-dev-switch {
  display: flex;
  align-items: center;
  gap: 4px;
}

.weather-dev-switch button {
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  padding: 6px 10px;
  border-radius: 9px;
  cursor: pointer;
}

.weather-dev-switch button.on {
  background: rgba(255, 255, 255, 0.92);
  color: #1c2733;
  font-weight: 600;
}

.weather-dev-scene {
  margin-left: 2px;
  font-size: 11px;
  opacity: 0.65;
  white-space: nowrap;
}

.weather-dev-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  line-height: 1;
}

.weather-dev-row .lbl {
  min-width: 44px;
  opacity: 0.8;
  white-space: nowrap;
}

.weather-dev-select {
  max-width: 150px;
  padding: 4px 6px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  font: inherit;
  font-size: 12px;
  outline: none;
}

.weather-dev-select option {
  background: #1c2733;
  color: #fff;
}

.weather-dev-row input[type='range'] {
  width: 104px;
  margin: 0;
  accent-color: #fff;
  cursor: pointer;
}

.weather-dev-row .val {
  min-width: 42px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  opacity: 0.9;
  white-space: nowrap;
}

.weather-dev-toggle {
  padding: 3px 10px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.85);
  font: inherit;
  font-size: 11px;
  line-height: 1.2;
  cursor: pointer;
}

.weather-dev-toggle:disabled {
  cursor: wait;
  opacity: 0.5;
}

.weather-dev-toggle.on {
  background: #fff;
  border-color: #fff;
  color: #1c2733;
  font-weight: 600;
}

.weather-dev-hint {
  font-size: 10px;
  opacity: 0.55;
  white-space: nowrap;
}
</style>
