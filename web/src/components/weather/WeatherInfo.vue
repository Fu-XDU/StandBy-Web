<template>
  <div class="weather-stage">
    <div class="weather-frame">
      <header class="weather-head">
        <div class="weather-lead">
          <div class="weather-condition">
            <WeatherMark :code="view.code" :tod="view.tod" />
            <span>{{ view.textZh }}</span>
          </div>
          <p v-if="rangeText" class="weather-range">{{ rangeText }}</p>
        </div>
        <time v-if="clockText" class="weather-time">{{ clockText }}</time>
      </header>

      <p class="weather-temp">{{ tempText }}<span class="deg">°</span></p>
      <!-- 右下角三种信息（实况、逐小时、逐日）之后挂在这里 -->
      <div class="weather-corner" />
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
  const hour = Number(digits[0] + digits[1])
  if (!Number.isFinite(hour)) return ''
  return `${hour}:${digits[2]}${digits[3]}`
})

const tempText = computed(() => String(Math.round(props.view.params.temp)))

const rangeText = computed(() => {
  const range = todayRange()
  if (!range) return ''
  return `H:${range.max}° L:${range.min}°`
})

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
/* 参考图里单张卡片的天空内容区是 288×133，字号和边距都按这块比例走。 */
.weather-stage {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.weather-frame {
  width: min(100cqw, calc(100cqh * 288 / 133));
  aspect-ratio: 288 / 133;
  position: relative;
  container-type: size;
  color: #fff;
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'PingFang SC', 'Helvetica Neue', sans-serif;
  -webkit-font-smoothing: antialiased;
}

.weather-head {
  position: absolute;
  top: 17.2cqh;
  left: 8.7cqw;
  right: 8.7cqw;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 4cqw;
}

.weather-lead {
  min-width: 0;
}

.weather-condition {
  display: flex;
  align-items: center;
  gap: 0.32em;
  font-size: 7.8cqh;
  font-weight: 500;
  letter-spacing: -0.015em;
  line-height: 1;
}

.weather-condition :deep(.weather-mark) {
  width: 0.92em;
  height: 0.92em;
}

.weather-condition span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.weather-range {
  margin: 0.7cqh 0 0;
  font-size: 5.1cqh;
  font-weight: 450;
  letter-spacing: -0.01em;
  line-height: 1;
  color: rgba(255, 255, 255, 0.92);
}

.weather-time {
  flex: none;
  font-size: 7.8cqh;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  line-height: 1;
}

.weather-temp {
  position: absolute;
  left: 7.4cqw;
  bottom: 13.6cqh;
  margin: 0;
  font-size: 58cqh;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.045em;
  line-height: 0.7;
  color: #a9cfe3;
}

.deg {
  font-size: 0.82em;
  font-weight: 400;
  letter-spacing: 0;
  margin-left: 0.01em;
  position: relative;
  top: -0.22em;
}

.weather-corner {
  position: absolute;
  right: 8.7cqw;
  bottom: 11cqh;
  left: 46cqw;
  height: 42cqh;
}
</style>
