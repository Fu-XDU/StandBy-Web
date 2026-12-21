<template>
  <div class="weather-stage">
    <div class="weather-frame">
      <div class="weather-condition">
        <WeatherMark :code="view.code" :tod="view.tod" />
        <span>{{ conditionText }}</span>
      </div>
      <p v-if="rangeText" class="weather-range">
        <template v-for="(part, index) in rangeParts" :key="index">
          <span v-if="part === ':'" class="colon">:</span>
          <template v-else>{{ part }}</template>
        </template>
      </p>
      <time v-if="clockText" class="weather-time">
        <span
          v-for="(char, index) in clockChars"
          :key="index"
          :class="char === ':' ? 'colon' : 'clock-digit'"
        >{{ char }}</span>
      </time>

      <p class="weather-temp">
        <span class="temp-digits">
          <span
            v-for="(digit, index) in tempDigits"
            :key="index"
            class="temp-digit"
            :class="{ 'is-sign': digit === '-', 'is-placeholder': digit === '—' }"
          >{{ digit }}</span>
        </span>
        <i class="deg"></i>
      </p>

      <div v-if="showPrecip && corner.precip" class="precip">
        <p v-if="corner.precip.summary" class="precip-summary">{{ corner.precip.summary }}</p>
        <div class="precip-bars" aria-hidden="true">
          <span
            v-for="(height, index) in precipBars"
            :key="index"
            class="precip-bar"
            :style="{ height }"
          />
        </div>
        <div class="precip-axis" />
        <div class="precip-scale">
          <span>{{ t('weather.now') }}</span>
          <span class="precip-end">{{ t('weather.twoHours') }}</span>
        </div>
      </div>

      <div v-else-if="cornerView === 'today'" class="corner corner-today">
        <div class="corner-cols">
          <div v-for="column in corner.today" :key="column.label" class="corner-col">
            <WeatherMark v-if="column.icon === 'current'" class="corner-glyph" :code="view.code" :tod="view.tod" />
            <img v-else class="corner-icon corner-glyph" :src="symbolUrl(column.icon)" alt="" />
            <span class="corner-value">{{ column.value }}</span>
            <span class="corner-label">{{ column.label }}</span>
          </div>
        </div>
      </div>

      <div v-else-if="cornerView === 'hourly' && hourlyColumns.length" class="corner corner-hourly">
        <div class="corner-cols">
          <div v-for="(column, index) in hourlyColumns" :key="`${column.label}-${index}`" class="corner-col">
            <span class="corner-time">{{ column.label }}</span>
            <WeatherMark class="corner-glyph" :code="column.code" :tod="column.tod" />
            <span class="corner-value">{{ column.temp }}</span>
          </div>
        </div>
      </div>

      <div v-else-if="cornerView === 'daily' && dailyColumns.length" class="corner corner-daily">
        <div class="corner-cols">
          <div v-for="(column, index) in dailyColumns" :key="`${column.label}-${index}`" class="corner-col">
            <span class="corner-time">{{ column.label }}</span>
            <WeatherMark class="corner-glyph" :code="column.code" tod="day" />
            <span class="corner-value">{{ column.high }}</span>
            <span class="corner-low">{{ column.low }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { weatherForecast } from '@/composables/useWeatherForecast'
import { useWeatherReady } from '@/composables/useWeatherReady'
import { useWeatherSettings } from '@/composables/useWeatherSettings'
import { cityLocalDate } from '@/lib/weatherForecastCache'
import { readCorner } from './corner'
import { formatTemperature } from './units'
import { weatherUnit } from './useWeatherUnits'
import { resolveCornerView, weatherCorner } from './useWeatherCorner'
import WeatherMark from './WeatherMark.vue'
import type { WeatherView } from './view'
import { qweatherConditionText, useI18n } from '@/i18n'

const props = defineProps<{
  view: WeatherView
  digits: string[]
}>()

const { selectedCity } = useWeatherSettings()
const { weatherReady } = useWeatherReady()
const { t, locale } = useI18n()
const conditionText = computed(() => {
  void locale.value
  return qweatherConditionText(props.view.code)
})

const clockText = computed(() => {
  const digits = props.digits
  if (digits.length < 4) return ''
  const hour = digits[0] + digits[1]
  const minute = digits[2] + digits[3]
  if (!/^\d{2}$/.test(hour) || !/^\d{2}$/.test(minute)) return ''
  return `${hour}:${minute}`
})

const clockChars = computed(() => [...clockText.value])

const cornerTimeH = computed(() => {
  const digits = props.digits
  if (digits.length >= 4) {
    const hour = Number(digits[0] + digits[1])
    const minute = Number(digits[2] + digits[3])
    if (Number.isInteger(hour) && Number.isInteger(minute) && hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return hour + minute / 60
    }
  }
  return props.view.params.time
})

const cornerView = computed(() =>
  resolveCornerView(weatherCorner.value, cornerTimeH.value, props.view.params.sunrise, props.view.params.sunset),
)

const tempText = computed(() =>
  weatherReady.value ? String(formatTemperature(props.view.params.temp, weatherUnit.value)) : '—',
)
const tempDigits = computed(() => [...tempText.value])

const rangeText = computed(() => {
  void locale.value
  if (!weatherReady.value) return t('weather.highLowEmpty')
  const range = todayRange()
  if (!range) return ''
  const unit = weatherUnit.value
  return t('weather.highLow', {
    high: formatTemperature(range.max, unit),
    low: formatTemperature(range.min, unit),
  })
})

const rangeParts = computed(() => splitColons(rangeText.value))

const symbolUrls = import.meta.glob('./assets/symbols/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

const corner = computed(() => {
  // 分钟数字每分钟变一次，用来让「55分后」跟着走。
  void props.digits
  void locale.value
  if (!weatherReady.value) return readCorner(null, null, new Date())
  return readCorner(weatherForecast.value, selectedCity.value, new Date(), weatherUnit.value)
})

const hourlyColumns = computed(() => {
  if (weatherReady.value) return corner.value.hourly
  if (cornerView.value !== 'hourly') return []
  return Array.from({ length: 4 }, () => ({
    label: '—',
    code: 999,
    tod: props.view.tod,
    temp: '—',
  }))
})

const dailyColumns = computed(() => {
  if (weatherReady.value) return corner.value.daily
  if (cornerView.value !== 'daily') return []
  return Array.from({ length: 4 }, () => ({
    label: '—',
    code: 999,
    high: '—',
    low: '—',
  }))
})

const showPrecip = computed(() => cornerView.value === 'hourly' && corner.value.raining && corner.value.precip != null)

const precipBars = computed(() => {
  const bars = corner.value.precip?.bars
  if (!showPrecip.value || !bars) return []
  return bars.map((height) => `${Math.max(0, Math.min(1, height)) * 100}%`)
})

function symbolUrl(name: string): string {
  return symbolUrls[`./assets/symbols/${name}.svg`] ?? ''
}

function splitColons(text: string): string[] {
  return text.split(/(:)/).filter((part) => part.length > 0)
}

function todayRange(): { max: number; min: number } | null {
  const city = selectedCity.value
  const data = weatherForecast.value?.daily?.data
  if (!city || data == null) return null
  const days = dailyItems(data)
  if (!days.length) return null
  const today = cityLocalDate(city)
  const item = days.find((day) => String(day.fxDate ?? '').replace(/-/g, '') === today) ?? days[0]
  const max = Number(item?.tempMax)
  const min = Number(item?.tempMin)
  if (!Number.isFinite(max) || !Number.isFinite(min)) return null
  return { max, min }
}

function dailyItems(data: unknown): Array<Record<string, unknown>> {
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { daily?: unknown }).daily)
      ? (data as { daily: unknown[] }).daily
      : []
  return list.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item))
}
</script>

<style scoped>
/* 位置都按参考图 2048×943 上量到的像素换算。 */
.weather-stage {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.weather-frame {
  width: min(100cqw, calc(100cqh * 2048 / 943));
  aspect-ratio: 2048 / 943;
  position: relative;
  container-type: size;
  color: #fff;
  font-family: 'SF Pro Display', 'SF Pro Text', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif;
  -webkit-font-smoothing: antialiased;
  --info-text-shadow: 0 0.16cqh 0.7cqh rgba(0, 0, 0, 0.31);
  --info-icon-shadow: drop-shadow(0 0.16cqh 0.55cqh rgba(0, 0, 0, 0.31));
}

.weather-condition {
  position: absolute;
  top: 14.53cqh;
  left: 7.91cqw;
  display: flex;
  align-items: center;
  gap: 0.8cqw;
  font-size: 6.05cqh;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1;
  text-shadow: var(--info-text-shadow);
}

.weather-condition :deep(.weather-mark) {
  width: 2.54cqw;
  height: 6.6cqh;
  filter: var(--info-icon-shadow);
}

.weather-range {
  position: absolute;
  top: 22.46cqh;
  left: 7.73cqw;
  margin: 0;
  font-size: 6.05cqh;
  font-weight: 500;
  letter-spacing: -0.005em;
  line-height: 0.8;
  opacity: 0.78;
}

.colon {
  display: inline-block;
  letter-spacing: 0;
  transform: translateY(-0.11em);
}

.weather-time {
  position: absolute;
  top: 15.38cqh;
  right: 8.04cqw;
  display: flex;
  align-items: flex-start;
  gap: 0.1em;
  font-size: 9cqh;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
  line-height: 0.8;
  text-shadow: var(--info-text-shadow);
}

.weather-time > :not(:last-child) {
  margin-right: -0.14em;
}

.clock-digit {
  width: 1ch;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.weather-temp {
  position: absolute;
  left: 6.75cqw;
  bottom: 14.55cqh;
  margin: 0;
  display: flex;
  align-items: flex-start;
  font-size: 52cqh;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
  line-height: 0.72;
  color: rgba(255, 255, 255, 0.78);
}

.temp-digits {
  display: flex;
  font-variant-numeric: tabular-nums;
}

.temp-digit {
  display: inline-block;
  width: 1ch;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.temp-digit:not(:last-child) {
  margin-right: -0.11em;
}

.temp-digit.is-sign,
.temp-digit.is-placeholder {
  width: auto;
}

.temp-digit.is-placeholder {
  font-size: 0.42em;
  line-height: 1;
  margin-top: 0.18em;
}

.deg {
  position: relative;
  flex: none;
  margin-top: 2.57cqh;
  margin-left: 0;
  width: 7.57cqw;
  height: 16.22cqh;
  box-sizing: border-box;
  border: 2.15cqw solid currentColor;
  border-radius: 50%;
}

.precip {
  position: absolute;
  top: 43.5cqh;
  left: 51.42cqw;
  right: 8.4cqw;
}

.precip-summary {
  margin: 0.68cqh 0 0 -0.21cqw;
  font-size: 6.11cqh;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 0.85;
}

.precip-bars {
  margin-top: 13.95cqh;
  height: 15.06cqh;
  display: flex;
  align-items: flex-end;
  gap: 0.342cqw;
}

.precip-bar {
  width: 1.025cqw;
  flex: none;
  border-radius: 999px;
  background: linear-gradient(180deg, #58aefb 0%, #4fb6ef 100%);
}

.precip-axis {
  height: 0.7cqh;
  margin-top: 0.9cqh;
  width: 100%;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.32);
}

.precip-scale {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-top: 2cqh;
  font-size: 6cqh;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 0.85;
}

.precip-scale span:first-child {
  margin-left: 0.26cqw;
}

.precip-end {
  margin-right: -0.23cqw;
  color: rgba(226, 236, 246, 0.78);
}

.corner {
  --corner-icon-size: 13cqh;
  position: absolute;
  top: 44cqh;
  left: 51cqw;
  right: 8cqw;
  bottom: 13cqh;
  display: flex;
  align-items: center;
}

.corner-cols {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.corner-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
}

/* 今日详情：图标 → 数值 → 说明 */
.corner-today {
  --today-shift: 8.5cqh;
  --today-icon-size: 10cqh;
  --today-icon-gap: 6.2cqh;
  --today-label-gap: 1cqh;
  --today-value-size: 5cqh;
  --today-label-size: 4cqh;
  transform: translateY(var(--today-shift));
}

.corner-today .corner-col > .corner-icon,
.corner-today .corner-col :deep(.weather-mark) {
  width: var(--today-icon-size);
  height: var(--today-icon-size);
}

.corner-today .corner-value {
  margin-top: var(--today-icon-gap);
  font-size: var(--today-value-size);
}

.corner-today .corner-label {
  margin-top: var(--today-label-gap);
  font-size: var(--today-label-size);
}

/* 小时预报：时刻 → 图标 → 温度 */
.corner-hourly {
  --hourly-shift: -1cqh;
  --hourly-icon-size: 13cqh;
  --hourly-above-gap: 8.3cqh;
  --hourly-below-gap: 8cqh;
  --hourly-time-size: 5.3cqh;
  --hourly-value-size: 6cqh;
  transform: translateY(var(--hourly-shift));
}

.corner-hourly .corner-col :deep(.weather-mark) {
  width: var(--hourly-icon-size);
  height: var(--hourly-icon-size);
}

.corner-hourly .corner-glyph {
  margin-top: var(--hourly-above-gap);
}

.corner-hourly .corner-time {
  font-size: var(--hourly-time-size);
}

.corner-hourly .corner-value {
  margin-top: var(--hourly-below-gap);
  font-size: var(--hourly-value-size);
}

/* 每日预报：星期 → 图标 → 最高 → 最低 */
.corner-daily {
  --daily-shift: 2.5cqh;
  --daily-above-gap: 3.5cqh;
  --daily-below-gap: 3.2cqh;
  --daily-low-gap: 1cqh;
  transform: translateY(var(--daily-shift));
}

.corner-daily .corner-glyph {
  margin-top: var(--daily-above-gap);
}

.corner-daily .corner-value {
  margin-top: var(--daily-below-gap);
}

.corner-daily .corner-low {
  margin-top: var(--daily-low-gap);
}

.corner-col > .corner-icon,
.corner-col :deep(.weather-mark) {
  width: var(--corner-icon-size);
  height: var(--corner-icon-size);
  object-fit: contain;
  flex: none;
  filter: var(--info-icon-shadow);
}

.corner-time,
.corner-value,
.corner-label,
.corner-low {
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  line-height: 1;
  white-space: nowrap;
}

.corner-time {
  font-size: 5.3cqh;
  font-weight: 600;
}

.corner-value {
  font-size: 6cqh;
  font-weight: 600;
}

.corner-label,
.corner-low {
  font-size: 5.7cqh;
  font-weight: 500;
  color: rgba(226, 236, 246, 0.78);
}
</style>
