<template>
  <div ref="rootEl" class="weather-clock">
    <WeatherBackground
      :condition="condition"
      :cover="coverPct / 100"
      :cloud-shift="cloudShift"
      :active="active"
      contained
    />

    <!-- 开发用：切换天气场景与云层参数（仅 DEV 显示） -->
    <div v-if="isDev" class="weather-dev-panel">
      <div class="weather-dev-switch">
        <button
          v-for="k in CONDITION_KEYS"
          :key="k"
          type="button"
          :class="{ on: k === condition }"
          @pointerdown.stop
          @click.stop="selectCondition(k)"
        >
          {{ CONDITION_LABELS[k] }}
        </button>
      </div>
      <label class="weather-dev-row">
        <span class="lbl">云量</span>
        <input
          v-model.number="coverPct"
          type="range"
          min="0"
          max="100"
          step="1"
          aria-label="云量"
          @pointerdown.stop
          @change="syncUrl"
        />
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
          @change="syncUrl"
        />
        <span class="val">{{ heightPct }}%</span>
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
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import WeatherBackground from './WeatherBackground.vue'
import { CONDITION_KEYS, isConditionKey } from './conditions'
import type { ConditionKey } from './types'

defineProps<{
  digits: string[]
  displayOpacity: (opacity: number) => number
  colonOpacity: number
  brightness: number
  isNightMode: boolean
}>()

// 暂时没有真实天气数据源：默认雨天，可用 ?weather=rain|heavyRain|snow 预览三种场景
const CONDITION_LABELS: Record<ConditionKey, string> = {
  rain: '雨',
  heavyRain: '暴雨',
  snow: '雪',
}

const isDev = import.meta.env.DEV

function resolveCondition(): ConditionKey {
  const raw = new URLSearchParams(window.location.search).get('weather')
  return raw !== null && isConditionKey(raw) ? raw : 'rain'
}

function resolvePercent(key: string, fallback: number): number {
  const raw = new URLSearchParams(window.location.search).get(key)
  const n = raw === null ? NaN : Number(raw)
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : fallback
}

const condition = ref<ConditionKey>(resolveCondition())

// 云量 0..100、云高 0..100（50 = 默认位置），与 WeatherDemo 一致；满量程对应 ±320 设计单位平移
const CLOUD_SHIFT_MAX = 320

const coverPct = ref(resolvePercent('cover', 100))
const heightPct = ref(resolvePercent('height', 50))
const cloudShift = computed(() => ((50 - heightPct.value) / 50) * CLOUD_SHIFT_MAX)

function syncUrl(): void {
  const url = new URL(window.location.href)
  url.searchParams.set('weather', condition.value)
  if (coverPct.value !== 100) url.searchParams.set('cover', String(coverPct.value))
  else url.searchParams.delete('cover')
  if (heightPct.value !== 50) url.searchParams.set('height', String(heightPct.value))
  else url.searchParams.delete('height')
  history.replaceState(null, '', url)
}

function selectCondition(k: ConditionKey): void {
  condition.value = k
  // 切换场景时云量/云高回到默认值
  coverPct.value = 100
  heightPct.value = 50
  syncUrl()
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
  padding: 6px 10px 8px;
  border-radius: 12px;
  background: rgba(16, 24, 34, 0.42);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  color: #fff;
}

.weather-dev-switch {
  display: flex;
  gap: 4px;
}

.weather-dev-switch button {
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  padding: 7px 12px;
  border-radius: 9px;
  cursor: pointer;
}

.weather-dev-switch button.on {
  background: rgba(255, 255, 255, 0.92);
  color: #1c2733;
  font-weight: 600;
}

.weather-dev-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  line-height: 1;
}

.weather-dev-row .lbl {
  opacity: 0.8;
  white-space: nowrap;
}

.weather-dev-row input[type='range'] {
  width: 110px;
  margin: 0;
  accent-color: #fff;
  cursor: pointer;
}

.weather-dev-row .val {
  width: 34px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  opacity: 0.9;
}
</style>
