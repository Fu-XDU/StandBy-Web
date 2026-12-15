<template>
  <div ref="rootEl" class="weather-clock">
    <WeatherBackground
      :condition="condition"
      :cover="1"
      :cloud-shift="0"
      :active="active"
      contained
    />

    <div class="weather-clock-inner" :style="{ opacity: displayOpacity(brightness) }">
      <div v-if="digits.length > 0" class="weather-time">
        <span class="weather-digit">{{ digits[0] }}</span>
        <span class="weather-digit">{{ digits[1] }}</span>
        <span class="weather-colon" :style="{ opacity: displayOpacity(colonOpacity) }">:</span>
        <span class="weather-digit">{{ digits[2] }}</span>
        <span class="weather-digit">{{ digits[3] }}</span>
      </div>
      <div class="weather-meta">
        <span class="weather-date">{{ dateText }}</span>
        <span class="weather-sep">·</span>
        <span class="weather-cond">{{ conditionLabel }}</span>
      </div>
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
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import WeatherBackground from './WeatherBackground.vue'
import { clockNow } from '@/composables/useTime'
import { isConditionKey } from './conditions'
import type { ConditionKey } from './types'

const props = defineProps<{
  digits: string[]
  displayOpacity: (opacity: number) => number
  colonOpacity: number
  brightness: number
  isNightMode: boolean
}>()

// 暂时没有真实天气数据源：默认雨天，可用 ?weather=rain|heavyRain|snow 预览三种场景
function resolveCondition(): ConditionKey {
  const raw = new URLSearchParams(window.location.search).get('weather')
  return raw !== null && isConditionKey(raw) ? raw : 'rain'
}

const condition = resolveCondition()

const CONDITION_LABELS: Record<ConditionKey, string> = {
  rain: '小雨',
  heavyRain: '大雨',
  snow: '小雪',
}

const conditionLabel = CONDITION_LABELS[condition]

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

const now = ref(clockNow())
let clockTimer: number | undefined

const updateNow = () => {
  now.value = clockNow()
}

const dateText = computed(() => {
  const d = now.value
  return `${d.getMonth() + 1}月${d.getDate()}日 周${WEEKDAYS[d.getDay()]}`
})

// 只有样式单元格滑动到视口内时才运行 WebGL，其它时钟类型激活时自动暂停
const rootEl = ref<HTMLElement | null>(null)
const active = ref(false)
let observer: IntersectionObserver | null = null

onMounted(() => {
  clockTimer = window.setInterval(updateNow, 30_000)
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
  if (clockTimer !== undefined) clearInterval(clockTimer)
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
  display: flex;
  align-items: center;
  justify-content: center;
}

.weather-clock-inner {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-bottom: 6vh;
  color: #fff;
  text-shadow: 0 2px 24px rgba(10, 20, 32, 0.35);
  user-select: none;
}

.weather-time {
  display: flex;
  align-items: center;
  font-family: 'SF-Pro-Rounded-Black', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif;
  font-size: 24vw;
  line-height: 1;
  letter-spacing: -0.8vw;
  font-variant-numeric: tabular-nums;
}

.weather-digit {
  display: inline-block;
}

.weather-colon {
  display: inline-block;
  margin: 0 0.6vw 0 0.2vw;
  font-size: 0.72em;
  transform: translateY(-0.04em);
}

.weather-meta {
  display: flex;
  align-items: center;
  gap: 1.6vw;
  margin-top: 2.4vw;
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif;
  font-size: 5vw;
  font-weight: 500;
  letter-spacing: 0.08vw;
  white-space: nowrap;
}

.weather-date {
  opacity: 0.92;
}

.weather-sep {
  opacity: 0.6;
}

.weather-cond {
  color: var(--color-1);
  color: color-mix(in srgb, var(--color-1) 55%, white);
  font-weight: 600;
}
</style>
