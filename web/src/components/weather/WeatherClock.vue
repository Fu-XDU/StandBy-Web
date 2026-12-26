<template>
  <div ref="rootEl" class="weather-clock">
    <div class="weather-scene" :style="{ opacity: displayOpacity(brightness) }">
      <WeatherBackground ref="background" :view="displayView" :active="active" contained />

      <div class="weather-info">
        <WeatherInfo :view="displayView" :digits="clockDigits" />
      </div>
    </div>

    <div v-if="setupHint" class="weather-setup">
      <p class="weather-setup-card" @mousedown.stop @touchstart.stop>
        {{ t('weather.setupPrefix') }}<button type="button" @click="requestOpenSettings">{{ t('common.settings') }}</button>{{ setupHint === 'city' ? t('weather.setupCitySuffix') : t('weather.setupApiSuffix') }}
      </p>
    </div>

    <WeatherDevPanel v-if="showWeatherDevPanel" :ready="background?.ready === true" @meteor="background?.triggerMeteor()" />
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
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useFloatConfig } from '@/composables/useFloatConfig'
import { requestOpenSettings } from '@/composables/useSettingsOpener'
import { useWeatherDemand } from '@/composables/useWeatherForecast'
import { useWeatherReady } from '@/composables/useWeatherReady'
import type { ForecastKind } from '@/lib/weatherForecastCache'
import { showWeatherDevPanel } from './devPanel'
import WeatherBackground from './WeatherBackground.vue'
import WeatherDevPanel from './WeatherDevPanel.vue'
import WeatherInfo from './WeatherInfo.vue'
import { DEFAULT_WEATHER_PARAMS } from './params'
import { weatherCorner } from './useWeatherCorner'
import { useWeatherPreview } from './useWeatherPreview'
import { buildWeatherView } from './view'
import { useI18n } from '@/i18n'

const props = defineProps<{
  digits: string[]
  displayOpacity: (opacity: number) => number
  colonOpacity: number
  brightness: number
  isNightMode: boolean
}>()

const { clockStyle } = useFloatConfig()
const preview = useWeatherPreview()
const { weatherReady, setupHint } = useWeatherReady()
const { t } = useI18n()

// 仅在天气表盘处于当前激活样式时按需拉取所需预报；右下角不需要分钟降水时不拉 minutely。
useWeatherDemand(() => {
  if (clockStyle.value !== 'weather') return []
  const kinds: ForecastKind[] = ['hourly', 'daily', 'air', 'sun', 'moon']
  if (weatherCorner.value === 'today' || weatherCorner.value === 'hourly' || weatherCorner.value === 'suggest') {
    kinds.push('minutely')
  }
  return kinds
})

const displayView = computed(() => {
  if (weatherReady.value) return preview.view
  return buildWeatherView({
    code: 999,
    scene: 'cloudy',
    tod: preview.view.tod,
    coverPct: 55,
    heightPct: 50,
    params: {
      ...DEFAULT_WEATHER_PARAMS,
      time: preview.view.tod === 'night' ? 0 : 12,
    },
  })
})

const clockDigits = computed(() => (preview.clockLive ? props.digits : digitsFromTimeH(preview.timeH)))

function digitsFromTimeH(timeH: number): string[] {
  const wrapped = ((timeH % 24) + 24) % 24
  let minutes = Math.round(wrapped * 60)
  if (minutes >= 24 * 60) minutes = 0
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  return [...`${String(hour).padStart(2, '0')}${String(minute).padStart(2, '0')}`]
}
const background = ref<InstanceType<typeof WeatherBackground> | null>(null)

// 只有样式单元格滑进视口时才跑 WebGL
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

.weather-scene {
  position: absolute;
  inset: 0;
}

.weather-info {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  container-type: size;
}

.weather-setup {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.weather-setup-card {
  pointer-events: auto;
  max-width: 34em;
  margin: 0 6vw;
  padding: 22px 28px;
  border-radius: 18px;
  background: rgba(16, 24, 34, 0.78);
  color: #fff;
  font-size: 20px;
  line-height: 1.65;
  text-align: center;
}

.weather-setup-card button {
  padding: 0;
  border: 0;
  background: none;
  color: #8ecbff;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
</style>
