<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { WeatherRenderer } from './WeatherRenderer'
import type { FrameStats, SceneKey, TimeOfDay, WeatherParams } from './types'

const props = withDefaults(defineProps<{
  condition: SceneKey
  /** 白天 / 夜晚形态 */
  tod?: TimeOfDay
  /** 云量 0..1（0 = 无云，1 = 满天） */
  cover: number
  /** 云层纵向偏移（设计单位，负值向上） */
  cloudShift: number
  /** 运行时气象参数（和风 API 字段手动模拟：风/气温/湿度/降水/AQI/日出日落/月相） */
  params?: WeatherParams
  /** 是否运行渲染循环（不可见时可传 false 省电） */
  active?: boolean
  /** 是否相对父容器定位（嵌入时钟单元格时用 absolute，而不是全屏 fixed） */
  contained?: boolean
}>(), {
  tod: 'day',
  active: true,
  contained: false,
})

const emit = defineEmits<{
  stats: [s: FrameStats]
}>()

const canvasEl = ref<HTMLCanvasElement | null>(null)
const error = ref('')

let renderer: WeatherRenderer | null = null
let ro: ResizeObserver | null = null
let destroyed = false
const ready = ref(false)

defineExpose({
  ready,
  triggerMeteor: () => renderer?.triggerMeteor(),
})

function syncRun(): void {
  if (!renderer || !ready.value || destroyed) return
  if (props.active) renderer.start()
  else renderer.stop()
}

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
    renderer.setCondition(props.condition, props.tod)
    renderer.setCloudCover(props.cover)
    renderer.setCloudShift(props.cloudShift)
    if (props.params) renderer.setParams(props.params)
    ready.value = true
    syncRun()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
})

function onWindowResize(): void {
  if (canvasEl.value) applySize(canvasEl.value)
}

watch(
  () => [props.condition, props.tod] as const,
  ([k, tod]) => {
    renderer?.setCondition(k, tod)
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

watch(
  () => props.params,
  (p) => {
    if (p) renderer?.setParams(p)
  },
  { deep: true },
)

watch(
  () => props.active,
  () => syncRun(),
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
  <canvas ref="canvasEl" class="weather-canvas" :class="{ contained }" aria-hidden="true"></canvas>
  <div v-if="error" class="weather-err" :class="{ contained }">{{ error }}</div>
</template>

<style scoped>
.weather-canvas {
  position: fixed;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}
.weather-canvas.contained,
.weather-err.contained {
  position: absolute;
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
