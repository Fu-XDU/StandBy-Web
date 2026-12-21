<template>
  <div class="weather-dev-panel" :class="{ 'is-collapsed': collapsed }">
    <div class="weather-dev-bar">
      <button
        type="button"
        class="weather-dev-apply"
        :disabled="!canApply"
        @pointerdown.stop
        @click.stop="applyApi"
      >
        {{ t('dev.applyApi') }}
      </button>
      <button
        type="button"
        class="weather-dev-fold"
        :aria-expanded="!collapsed"
        :aria-label="collapsed ? t('dev.expand') : t('dev.collapse')"
        @pointerdown.stop
        @click.stop="collapsed = !collapsed"
      >
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" :class="{ up: !collapsed }">
          <path d="M2 4.5 L6 8.5 L10 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </div>
    <div v-show="!collapsed" class="weather-dev-body">
    <span class="weather-dev-status">{{ applyHint }}</span>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.weather') }}</span>
      <select
        v-model.number="preview.code"
        class="weather-dev-select"
        :aria-label="t('dev.condition')"
        @pointerdown.stop
        @change="preview.selectCode()"
      >
        <option v-for="item in QWEATHER_CONDITIONS" :key="item.code" :value="item.code">
          {{ item.code }} {{ qweatherConditionText(item.code) }}
        </option>
      </select>
    </label>
    <div class="weather-dev-switch">
      <button
        v-for="tod in TIME_OF_DAY_KEYS"
        :key="tod"
        type="button"
        :class="{ on: tod === preview.tod }"
        @pointerdown.stop
        @click.stop="preview.selectTod(tod)"
      >
        {{ tod === 'day' ? t('dev.day') : t('dev.night') }}
      </button>
      <span class="weather-dev-scene">{{ preview.scene }} · {{ fmtHour(preview.timeH) }}</span>
    </div>

    <div class="weather-dev-sec">{{ t('dev.cloudSection') }}</div>
    <div class="weather-dev-row">
      <span class="lbl">{{ t('dev.precipIntensity') }}</span>
      <span class="val weather-dev-precip">{{ preview.precipPct !== null ? `${preview.precipPct}%` : '—' }}</span>
    </div>
    <div class="weather-dev-row">
      <span class="lbl">{{ t('dev.rainbow') }}</span>
      <button
        type="button"
        class="weather-dev-toggle"
        :class="{ on: preview.rainbowOn }"
        @pointerdown.stop
        @click.stop="preview.rainbowOn = !preview.rainbowOn"
      >
        {{ preview.rainbowOn ? t('dev.on') : t('dev.off') }}
      </button>
      <span class="weather-dev-hint">{{ preview.rainbowPossible ? t('dev.rainbowPossible') : t('dev.rainbowHint') }}</span>
    </div>
    <div class="weather-dev-row">
      <span class="lbl">{{ t('dev.meteor') }}</span>
      <button
        type="button"
        class="weather-dev-toggle"
        :disabled="!ready"
        @pointerdown.stop
        @click.stop="emit('meteor')"
      >
        {{ t('dev.triggerMeteor') }}
      </button>
      <span class="weather-dev-hint">{{ t('dev.meteorHint') }}</span>
    </div>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.cloudCover') }}</span>
      <input v-model.number="preview.coverPct" type="range" min="0" max="100" step="1" :aria-label="t('dev.cloudCover')" @pointerdown.stop />
      <span class="val">{{ preview.coverPct }}%</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.cloudHeight') }}</span>
      <input
        v-model.number="preview.heightPct"
        type="range"
        min="0"
        max="100"
        step="1"
        :aria-label="t('dev.cloudHeightAria')"
        @pointerdown.stop
      />
      <span class="val">{{ preview.heightPct }}%</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.pop') }}</span>
      <input v-model.number="preview.pop" type="range" min="0" max="100" step="1" :aria-label="t('dev.pop')" @pointerdown.stop />
      <span class="val">{{ preview.pop }}%</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.precip') }}</span>
      <input
        v-model.number="preview.precip"
        type="range"
        min="0"
        max="20"
        step="0.5"
        :aria-label="t('dev.precip')"
        @pointerdown.stop
      />
      <span class="val">{{ preview.precip.toFixed(1) }}mm</span>
    </label>

    <div class="weather-dev-sec">{{ t('dev.windSection') }}</div>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.windSpeed') }}</span>
      <input
        v-model.number="preview.windSpeed"
        type="range"
        min="0"
        max="60"
        step="1"
        :aria-label="t('dev.windSpeed')"
        @pointerdown.stop
      />
      <span class="val">{{ preview.windSpeed }}km/h</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.windDir') }}</span>
      <input
        v-model.number="preview.wind360"
        type="range"
        min="0"
        max="360"
        step="5"
        :aria-label="t('dev.windDir')"
        @pointerdown.stop
      />
      <span class="val">{{ windDirLabel(preview.wind360) }} {{ preview.wind360 }}°</span>
    </label>

    <div class="weather-dev-sec">{{ t('dev.airSection') }}</div>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.temp') }}</span>
      <input v-model.number="preview.temp" type="range" min="-30" max="50" step="1" :aria-label="t('dev.temp')" @pointerdown.stop />
      <span class="val">{{ preview.temp }}℃</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.humidity') }}</span>
      <input
        v-model.number="preview.humidity"
        type="range"
        min="0"
        max="100"
        step="1"
        :aria-label="t('dev.humidityAria')"
        @pointerdown.stop
      />
      <span class="val">{{ preview.humidity }}%</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">AQI</span>
      <input v-model.number="preview.aqi" type="range" min="0" max="500" step="1" :aria-label="t('dev.aqiAria')" @pointerdown.stop />
      <span class="val">{{ aqiLevelLabel(preview.aqi) }} {{ preview.aqi }}</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.pollutant') }}</span>
      <select v-model="preview.pollutant" class="weather-dev-select" :aria-label="t('dev.pollutant')" @pointerdown.stop>
        <option v-for="p in POLLUTANT_OPTIONS" :key="p.code" :value="p.code">{{ p.label }}</option>
      </select>
    </label>

    <div class="weather-dev-sec">{{ t('dev.astroSection') }}</div>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.time') }}</span>
      <input
        v-model.number="preview.timeH"
        type="range"
        min="0"
        max="24"
        step="0.25"
        :aria-label="t('dev.timeAria')"
        @pointerdown.stop
        @input="preview.holdClock()"
      />
      <span class="val">{{ fmtHour(preview.timeH) }}</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.sunrise') }}</span>
      <input
        v-model.number="preview.sunriseH"
        type="range"
        min="0"
        max="12"
        step="0.25"
        :aria-label="t('dev.sunriseAria')"
        @pointerdown.stop
      />
      <span class="val">{{ fmtHour(preview.sunriseH) }}</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.sunset') }}</span>
      <input
        v-model.number="preview.sunsetH"
        type="range"
        min="12"
        max="24"
        step="0.25"
        :aria-label="t('dev.sunsetAria')"
        @pointerdown.stop
      />
      <span class="val">{{ fmtHour(preview.sunsetH) }}</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.moonrise') }}</span>
      <input
        v-model.number="preview.moonriseH"
        type="range"
        min="0"
        max="24"
        step="0.25"
        :aria-label="t('dev.moonriseAria')"
        @pointerdown.stop
      />
      <span class="val">{{ fmtHour(preview.moonriseH) }}</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.moonset') }}</span>
      <input
        v-model.number="preview.moonsetH"
        type="range"
        min="0"
        max="24"
        step="0.25"
        :aria-label="t('dev.moonsetAria')"
        @pointerdown.stop
      />
      <span class="val">{{ fmtHour(preview.moonsetH) }}</span>
    </label>
    <label class="weather-dev-row">
      <span class="lbl">{{ t('dev.moonPhase') }}</span>
      <input
        :value="preview.moonIndex"
        type="range"
        min="0"
        max="27"
        step="1"
        :aria-label="t('dev.moonPhase')"
        @pointerdown.stop
        @input="onMoonSlider"
      />
      <span class="val">{{ moonPhaseName(preview.moonPhase) }} {{ preview.moonIllumPct }}%</span>
    </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { weatherForecast } from '@/composables/useWeatherForecast'
import { useWeatherSettings } from '@/composables/useWeatherSettings'
import { readApiWeather } from './apiWeather'
import { TIME_OF_DAY_KEYS } from './conditions'
import { POLLUTANT_OPTIONS, aqiLevelLabel, fmtHour, moonPhaseName, windDirLabel } from './params'
import { QWEATHER_CONDITIONS } from './qweather'
import { useWeatherPreviewState } from './useWeatherPreview'
import { qweatherConditionText, useI18n } from '@/i18n'

defineProps<{
  /** 背景贴图加载完成前，流星按钮不可点 */
  ready: boolean
}>()

const emit = defineEmits<{
  meteor: []
}>()

const preview = useWeatherPreviewState()
const { selectedCity } = useWeatherSettings()
const { t, locale } = useI18n()
const appliedText = ref('')
const collapsed = ref(false)

watch(weatherForecast, () => {
  appliedText.value = ''
})

const canApply = computed(() => {
  const cache = weatherForecast.value
  const city = selectedCity.value
  if (!cache || !city) return false
  return readApiWeather(cache, city) != null
})

const applyHint = computed(() => {
  if (appliedText.value) return appliedText.value
  void locale.value
  if (!selectedCity.value) return t('dev.needCity')
  if (!weatherForecast.value) return t('dev.waiting')
  if (!canApply.value) return t('dev.noFields')
  return t('dev.cached', { name: selectedCity.value.name })
})

function applyApi(): void {
  const summary = preview.applyApiWeather()
  appliedText.value = summary ? t('dev.applied', { summary }) : t('dev.noFields')
}

function onMoonSlider(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  preview.moonIndex = value
  preview.moonIllum = null
}
</script>

<style scoped>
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

.weather-dev-panel.is-collapsed {
  overflow: hidden;
  padding: 6px;
}

.weather-dev-bar {
  display: flex;
  align-items: center;
  gap: 4px;
}

.weather-dev-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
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

.weather-dev-apply {
  flex: 1;
  border: 0;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.92);
  color: #1c2733;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  padding: 7px 10px;
  cursor: pointer;
}

.weather-dev-fold {
  flex: none;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.weather-dev-fold svg.up {
  transform: rotate(180deg);
}

.weather-dev-apply:disabled {
  cursor: not-allowed;
  background: rgba(255, 255, 255, 0.16);
  color: rgba(255, 255, 255, 0.5);
  font-weight: 500;
}

.weather-dev-status {
  font-size: 10px;
  line-height: 1.35;
  opacity: 0.7;
  white-space: normal;
  max-width: 220px;
}
</style>
