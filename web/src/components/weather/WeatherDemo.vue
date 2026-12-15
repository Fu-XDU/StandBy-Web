<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import WeatherBackground from './WeatherBackground.vue'
import { CONDITION_KEYS, CONDITIONS, isConditionKey } from './conditions'
import type { ConditionKey, FrameStats } from './types'

function initialCondition(): ConditionKey {
  const h = window.location.hash.slice(1)
  return isConditionKey(h) ? h : 'rain'
}

const condition = ref<ConditionKey>(initialCondition())

/** 云量百分比：默认取当前条件的 vfx.cover，可用 ?cover=0..100 覆盖（方便调试/分享） */
function initialCover(k: ConditionKey): number {
  const raw = new URLSearchParams(window.location.search).get('cover')
  if (raw !== null) {
    const n = Number(raw)
    if (Number.isFinite(n)) return Math.min(100, Math.max(0, Math.round(n)))
  }
  return Math.round(CONDITIONS[k].vfx.cover * 100)
}

/** 云高滑杆：0 = 最低（云层整体下移到最下），100 = 最高（整体上移），50 = 默认位置；?height=0..100 覆盖 */
function initialHeight(): number {
  const raw = new URLSearchParams(window.location.search).get('height')
  const n = raw === null ? NaN : Number(raw)
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 50
}

/** 云高滑杆满量程对应的纵向平移（设计单位）：±320 ≈ ±256 CSS px */
const CLOUD_SHIFT_MAX = 320

const coverPct = ref<number>(initialCover(condition.value))
const heightPct = ref<number>(initialHeight())
const cloudShift = computed(() => ((50 - heightPct.value) / 50) * CLOUD_SHIFT_MAX)
const stats = ref<FrameStats | null>(null)

watch(condition, (k) => {
  history.replaceState(null, '', `#${k}`)
  coverPct.value = Math.round(CONDITIONS[k].vfx.cover * 100)
  heightPct.value = 50
})

const sub = computed(() => CONDITIONS[condition.value].sub)

function onStats(s: FrameStats): void {
  stats.value = s
}

const hudText = computed(() => {
  const s = stats.value
  if (!s) return ''
  const t = s.tile
  return (
    `${s.key} · cells ${s.cells} · vfx ${s.clouds} · cover ${Math.round(s.cover * 100)}% · y ${Math.round(s.cloudShift)} · view ${Math.round(s.viewW)}×${Math.round(s.viewH)} · scale ${s.scale.toFixed(3)} · span ×${s.birthScale.toFixed(2)}\n` +
    (t
      ? `tile  ${t.period}pt  ${t.speed.toFixed(1)}/s  α ${t.opacity.toFixed(4)}  scroll ${t.scroll.toFixed(1)}\n`
      : 'tile  —\n') +
    `inst ${String(s.instances).padStart(4)}  fps ${s.fps.toFixed(0)}  t ${s.time.toFixed(1)}s`
  )
})
</script>

<template>
  <WeatherBackground :condition="condition" :cover="coverPct / 100" :cloud-shift="cloudShift" @stats="onStats" />

  <div class="clouds">
    <label class="row">
      <span class="lbl">云量</span>
      <input v-model.number="coverPct" type="range" min="0" max="100" step="1" aria-label="云量" />
      <span class="val">{{ coverPct }}%</span>
    </label>
    <label class="row">
      <span class="lbl">云高</span>
      <input v-model.number="heightPct" type="range" min="0" max="100" step="1" aria-label="云层高度" />
      <span class="val">{{ heightPct }}%</span>
    </label>
  </div>

  <div class="card">
    <div class="c">Cupertino</div>
    <div class="t">12°</div>
    <div class="s">{{ sub }}</div>
  </div>

  <div class="tabs">
    <button
      v-for="k in CONDITION_KEYS"
      :key="k"
      :class="{ on: k === condition }"
      type="button"
      @click="condition = k"
    >
      {{ CONDITIONS[k].label }}
    </button>
  </div>

  <div v-if="hudText" class="hud">{{ hudText }}</div>
</template>

<style scoped>
.card {
  position: fixed;
  left: 50%;
  top: 26px;
  transform: translateX(-50%);
  text-align: center;
  color: #fff;
  pointer-events: none;
  text-shadow: 0 1px 14px rgba(0, 0, 0, 0.28);
  user-select: none;
}
.card .c {
  font-size: 22px;
  font-weight: 500;
}
.card .t {
  font-size: 72px;
  font-weight: 200;
  line-height: 1.05;
  letter-spacing: -2px;
}
.card .s {
  font-size: 14px;
  opacity: 0.85;
  margin-top: 2px;
}

.tabs {
  position: fixed;
  left: 50%;
  bottom: 22px;
  transform: translateX(-50%);
  display: flex;
  gap: 6px;
  padding: 5px;
  border-radius: 14px;
  background: rgba(20, 28, 38, 0.38);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.tabs button {
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font: 13px/1 inherit;
  padding: 8px 14px;
  border-radius: 10px;
  cursor: pointer;
}
.tabs button.on {
  background: rgba(255, 255, 255, 0.9);
  color: #1c2733;
  font-weight: 500;
}

.hud {
  position: fixed;
  left: 12px;
  bottom: 12px;
  color: #fff;
  font: 11px/1.55 ui-monospace, SFMono-Regular, Menlo, monospace;
  background: rgba(16, 24, 34, 0.42);
  padding: 8px 10px;
  border-radius: 8px;
  white-space: pre;
  pointer-events: none;
}
.clouds {
  position: fixed;
  right: 14px;
  top: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(20, 28, 38, 0.38);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  color: #fff;
  font-size: 12px;
  user-select: none;
}
.clouds .row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.clouds .lbl {
  opacity: 0.8;
  white-space: nowrap;
}
.clouds input[type='range'] {
  width: 120px;
  accent-color: #fff;
  cursor: pointer;
}
.clouds .val {
  width: 34px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  opacity: 0.9;
}
@media (max-width: 720px) {
  .hud {
    display: none;
  }
}
</style>
