<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { WeatherRenderer } from './WeatherRenderer'
import type { FrameStats } from './types'
import type { WeatherView } from './view'

const props = withDefaults(defineProps<{
  /** 背景和信息层共用的天气视图 */
  view: WeatherView
  /** 是否运行渲染循环（不可见时可传 false 省电） */
  active?: boolean
  /** 是否相对父容器定位（嵌入时钟单元格时用 absolute，而不是全屏 fixed） */
  contained?: boolean
}>(), {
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
    renderer.setCondition(props.view.scene, props.view.tod)
    renderer.setCloudCover(props.view.cover)
    renderer.setCloudShift(props.view.cloudShift)
    renderer.setParams(props.view.params)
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
  () => [props.view.scene, props.view.tod] as const,
  ([scene, tod], prev) => {
    if (prev && prev[0] === scene && prev[1] === tod) return
    renderer?.setCondition(scene, tod)
  },
)

watch(
  () => props.view.cover,
  (v) => {
    renderer?.setCloudCover(v)
  },
)

watch(
  () => props.view.cloudShift,
  (v) => {
    renderer?.setCloudShift(v)
  },
)

watch(
  () => props.view.params,
  (p) => {
    renderer?.setParams(p)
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
