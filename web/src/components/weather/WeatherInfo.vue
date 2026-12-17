<template>
  <div class="weather-stage">
    <div class="weather-frame">
      <div class="weather-condition">
        <WeatherMark :code="view.code" :tod="view.tod" />
        <span>{{ view.textZh }}</span>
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
            :class="{ 'is-sign': digit === '-' }"
          >{{ digit }}</span>
        </span>
        <i class="deg"></i>
      </p>

      <div v-if="minutely" class="precip">
        <p v-if="precipSummary" class="precip-summary">{{ precipSummary }}</p>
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
          <span>现在</span>
          <span class="precip-end">60分钟</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { weatherForecast } from '@/composables/useWeatherForecast'
import { useWeatherSettings } from '@/composables/useWeatherSettings'
import { cityLocalDate } from '@/lib/weatherForecastCache'
import WeatherMark from './WeatherMark.vue'
import type { WeatherView } from './view'

const props = defineProps<{
  view: WeatherView
  digits: string[]
}>()

const { selectedCity } = useWeatherSettings()

const clockText = computed(() => {
  const digits = props.digits
  if (digits.length < 4) return ''
  const hour = digits[0] + digits[1]
  const minute = digits[2] + digits[3]
  if (!/^\d{2}$/.test(hour) || !/^\d{2}$/.test(minute)) return ''
  return `${hour}:${minute}`
})

const clockChars = computed(() => [...clockText.value])

const tempText = computed(() => String(Math.round(props.view.params.temp)))
const tempDigits = computed(() => [...tempText.value])

const rangeText = computed(() => {
  const range = todayRange()
  if (!range) return ''
  return `最高${range.max}° 最低${range.min}°`
})

const rangeParts = computed(() => splitColons(rangeText.value))

const minutely = computed(() => readMinutely(weatherForecast.value?.minutely?.data))

const precipSummary = computed(() => minutely.value?.summary ?? '')

const precipBars = computed(() => {
  const bars = minutely.value?.bars
  if (!bars) return []
  return bars.map((height) => `${Math.max(0, Math.min(1, height)) * 100}%`)
})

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
  return { max: Math.round(max), min: Math.round(min) }
}

function readMinutely(data: unknown): { summary: string; bars: number[] } | null {
  if (!data || typeof data !== 'object') return null
  const record = data as { summary?: unknown; minutely?: unknown }
  if (!Array.isArray(record.minutely) || !record.minutely.length) return null
  const values = record.minutely.slice(0, 12).map((item) => {
    const precip = Number((item as { precip?: unknown })?.precip)
    return Number.isFinite(precip) ? Math.max(0, precip) : 0
  })
  while (values.length < 12) values.push(0)
  const max = Math.max(...values)
  return {
    summary: typeof record.summary === 'string' ? record.summary : '',
    bars: values.map((value) => (max > 0 ? value / max : 0)),
  }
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
}

.weather-condition :deep(.weather-mark) {
  width: 2.54cqw;
  height: 6.6cqh;
  filter: brightness(0) invert(1);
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
  color: rgba(255, 255, 255, 0.5);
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

.temp-digit.is-sign {
  width: auto;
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
</style>
