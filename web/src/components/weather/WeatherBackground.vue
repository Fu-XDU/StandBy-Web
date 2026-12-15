<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { WeatherRenderer } from './WeatherRenderer'
import type { ConditionKey, FrameStats } from './types'

const props = defineProps<{
  condition: ConditionKey
  /** 云量 0..1（0 = 无云，1 = 满天） */
  cover: number
  /** 云层纵向偏移（设计单位，负值向上） */
  cloudShift: number
}>()

const emit = defineEmits<{
  stats: [s: FrameStats]
}>()

const canvasEl = ref<HTMLCanvasElement | null>(null)
const error = ref('')

let renderer: WeatherRenderer | null = null
let ro: ResizeObserver | null = null
let destroyed = false

function applySize(el: HTMLCanvasElement): void {
  if (!renderer) return
  const rect = el.getBoundingClientRect()
  const w = rect.width || window.innerWidth
  const h = rect.height || window.innerHeight
  renderer.resize(w, h, window.devicePixelRatio || 1)
}

onMounted(async () => {
  const el = canvasEl.value
  if (!el) return

  try {
    renderer = new WeatherRenderer(el)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
    return
  }

  applySize(el)
  ro = new ResizeObserver(() => applySize(el))
  ro.observe(el)
  window.addEventListener('resize', onWindowResize)

  try {
    await renderer.load()
    if (destroyed || !renderer) return
    renderer.onStats = (s) => emit('stats', s)
    renderer.setCondition(props.condition)
    renderer.setCloudCover(props.cover)
    renderer.setCloudShift(props.cloudShift)
    renderer.start()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
})

function onWindowResize(): void {
  if (canvasEl.value) applySize(canvasEl.value)
}

watch(
  () => props.condition,
  (k) => {
    renderer?.setCondition(k)
  },
)

watch(
  () => props.cover,
  (v) => {
    renderer?.setCloudCover(v)
  },
)

watch(
  () => props.cloudShift,
  (v) => {
    renderer?.setCloudShift(v)
  },
)

onBeforeUnmount(() => {
  destroyed = true
  window.removeEventListener('resize', onWindowResize)
  ro?.disconnect()
  ro = null
  renderer?.destroy()
  renderer = null
})
</script>

<template>
  <canvas ref="canvasEl" class="weather-canvas" aria-hidden="true"></canvas>
  <div v-if="error" class="weather-err">{{ error }}</div>
</template>

<style scoped>
.weather-canvas {
  position: fixed;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}
.weather-err {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  color: #fff;
  background: #22303f;
  font-size: 14px;
  text-align: center;
}
</style>
