<template>
  <div class="color-panel-overlay" @click.self="$emit('close')">
    <button class="settings-btn" @click="$emit('open-settings')" :aria-label="t('common.settings')">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
           stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="3"/>
        <path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
      </svg>
    </button>

    <div class="panel-content" :class="{ visible: contentVisible }">
      <div class="tool-row" :class="{ 'is-weather': styleId === 'weather' }">
        <div class="brightness-row">
          <svg class="brightness-icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="12" cy="12" r="5"/>
            <line x1="12" y1="1" x2="12" y2="3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            <line x1="12" y1="21" x2="12" y2="23" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" stroke="currentColor" stroke-width="2"
                  stroke-linecap="round"/>
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" stroke="currentColor" stroke-width="2"
                  stroke-linecap="round"/>
            <line x1="1" y1="12" x2="3" y2="12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            <line x1="21" y1="12" x2="23" y2="12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" stroke="currentColor" stroke-width="2"
                  stroke-linecap="round"/>
            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" stroke="currentColor" stroke-width="2"
                  stroke-linecap="round"/>
          </svg>
          <el-slider
              v-model="brightnessPercent"
              :min="0"
              :max="100"
              :show-tooltip="false"
              class="brightness-slider"
          />
        </div>
        <button
            v-if="styleId === 'weather'"
            class="fullscreen-btn"
            type="button"
            :aria-label="isFullscreen ? t('panel.exitFullscreen') : t('panel.fullscreen')"
            @pointerdown.stop
            @touchend.stop.prevent="onFullscreenTap"
            @click.stop.prevent="onFullscreenTap"
        >
          <svg v-if="!isFullscreen" width="18" height="18" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 3 21 3 21 9"/>
            <polyline points="9 21 3 21 3 15"/>
            <line x1="21" y1="3" x2="14" y2="10"/>
            <line x1="3" y1="21" x2="10" y2="14"/>
          </svg>
          <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="4 14 10 14 10 20"/>
            <polyline points="20 10 14 10 14 4"/>
            <line x1="14" y1="10" x2="21" y2="3"/>
            <line x1="3" y1="21" x2="10" y2="14"/>
          </svg>
        </button>
      </div>

      <div v-if="styleId === 'weather'" class="corner-panel">
        <span class="corner-panel-title">{{ t('panel.moreInfo') }}</span>
        <div class="corner-options">
          <button
            v-for="option in cornerOptions"
            :key="option.id"
            type="button"
            class="corner-option"
            :class="{ on: weatherCorner === option.id }"
            @pointerdown.stop
            @click="selectCorner(option.id)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <!-- 数字时钟专属：右侧天气信息双位置配置 -->
      <div v-if="styleId === 'numerical'" class="numerical-weather-panel">
        <div class="numerical-weather-header">
          <span class="corner-panel-title">{{ t('panel.weatherInfo') }}</span>
          <button
            v-if="!credentialReady"
            type="button"
            class="weather-setup-link"
            @pointerdown.stop
            @click="$emit('open-settings')"
          >
            {{ t('panel.weatherVerifyHint') }}
          </button>
          <button
            v-else-if="!selectedCity"
            type="button"
            class="weather-setup-link"
            @pointerdown.stop
            @click="$emit('open-settings')"
          >
            {{ t('panel.weatherCityHint') }}
          </button>
        </div>
        <div class="numerical-weather-slot-row">
          <span class="numerical-slot-label">{{ t('panel.weatherSlotTop') }}</span>
          <div class="numerical-slot-options">
            <button
              v-for="option in numericalWeatherOptions"
              :key="'top-' + option.id"
              type="button"
              class="numerical-slot-option"
              :class="{
                on: credentialReady && numericalWeatherTop === option.id,
                locked: !credentialReady,
              }"
              :disabled="!credentialReady"
              @pointerdown.stop
              @click="selectNumericalWeather('top', option.id)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
        <div class="numerical-weather-slot-row">
          <span class="numerical-slot-label">{{ t('panel.weatherSlotBottom') }}</span>
          <div class="numerical-slot-options">
            <button
              v-for="option in numericalWeatherOptions"
              :key="'bottom-' + option.id"
              type="button"
              class="numerical-slot-option"
              :class="{
                on: credentialReady && numericalWeatherBottom === option.id,
                locked: !credentialReady,
              }"
              :disabled="!credentialReady"
              @pointerdown.stop
              @click="selectNumericalWeather('bottom', option.id)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- 数字时钟专属：长按选择股票行情 -->
      <div v-if="styleId === 'numerical'" class="stock-panel-box">
        <div class="stock-panel-top">
          <span class="stock-panel-title">{{ t('panel.stocks') }}</span>
          <span class="stock-panel-count">{{ (numericalStocks || []).length }}/3</span>
        </div>
        <div v-if="stockLoadError" class="stock-error-row">
          <span class="stock-error-msg">{{ stockLoadError }}</span>
          <button class="retry-btn" type="button" @click="loadStockOptions">{{ t('common.retry') }}</button>
        </div>
        <el-select
          v-model="numericalStocks"
          multiple
          :multiple-limit="3"
          :placeholder="t('panel.stockPlaceholder')"
          size="small"
          class="stock-panel-select"
          :loading="isLoadingStocks"
          clearable
        >
          <el-option
            v-for="item in stockOptionsWithSelected"
            :key="item.value"
            :label="item.fullTitle || item.name"
            :value="item.value"
          >
            <div class="stock-option-row">
              <span class="option-name">{{ item.name }}</span>
              <span class="option-price">{{ item.price }}</span>
            </div>
          </el-option>
        </el-select>
      </div>

      <div v-if="styleId !== 'weather'" class="color-row-wrap">
        <div class="color-row">
          <div
              v-for="(color, index) in colors"
              :key="color[0] + color[1]"
              class="color-dot-wrapper"
              :class="{ selected: selectedColorIndex === index }"
              @click="selectColor(index)"
          >
            <div class="color-dot"
                 :style="{ backgroundImage: `linear-gradient(to right, ${color[0]} 50%, ${color[1]} 50%)` }"/>
          </div>
        </div>
        <button
            class="fullscreen-btn"
            type="button"
            :aria-label="isFullscreen ? t('panel.exitFullscreen') : t('panel.fullscreen')"
            @pointerdown.stop
            @touchend.stop.prevent="onFullscreenTap"
            @click.stop.prevent="onFullscreenTap"
        >
          <svg v-if="!isFullscreen" width="18" height="18" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 3 21 3 21 9"/>
            <polyline points="9 21 3 21 3 15"/>
            <line x1="21" y1="3" x2="14" y2="10"/>
            <line x1="3" y1="21" x2="10" y2="14"/>
          </svg>
          <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="4 14 10 14 10 20"/>
            <polyline points="20 10 14 10 14 4"/>
            <line x1="14" y1="10" x2="21" y2="3"/>
            <line x1="3" y1="21" x2="10" y2="14"/>
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import {ElMessage, ElMessageBox} from 'element-plus'
import {clampOpacity} from '@/config/floatConfig'
import {useFloatConfig} from '@/composables/useFloatConfig'
import {useWeatherSettings} from '@/composables/useWeatherSettings'
import {weatherCorner, type WeatherCornerMode} from '@/components/weather/useWeatherCorner'
import {NUMERICAL_WEATHER_SLOTS, type NumericalWeatherSlot} from '@/components/weather/numericalWeather'
import {numericalWeatherBottom, numericalWeatherTop} from '@/components/weather/useNumericalWeather'
import {extractStockItems, fetchGlanceMenu, type StockItem} from '@/composables/useGlanceStocks'
import {
  exitAppFullscreen,
  isFullscreenActive,
  isStandaloneDisplay,
  onFullscreenChange,
  requestAppFullscreen,
  supportsNativeFullscreen,
} from '@/utils/fullscreen'
import {useI18n} from '@/i18n'

const props = defineProps<{
  colors: string[][]
  styleId?: string
}>()

defineEmits<{
  close: []
  'open-settings': []
}>()

const {selectedColorIndex, brightness, numericalStocks} = useFloatConfig()
const {credentialReady, selectedCity} = useWeatherSettings()
const {t, locale} = useI18n()

const numericalWeatherOptions = computed(() => {
  void locale.value
  return NUMERICAL_WEATHER_SLOTS.map((id) => ({
    id,
    label: t(`panel.weatherSlots.${id}`),
  }))
})

const selectNumericalWeather = (position: 'top' | 'bottom', id: NumericalWeatherSlot) => {
  if (!credentialReady.value) return
  if (position === 'top') numericalWeatherTop.value = id
  else numericalWeatherBottom.value = id
}

const cornerOptions = computed(() => {
  void locale.value
  return [
    { id: 'none' as const, label: t('panel.cornerNone') },
    { id: 'suggest' as const, label: t('panel.cornerSuggest') },
    { id: 'today' as const, label: t('panel.cornerToday') },
    { id: 'hourly' as const, label: t('panel.cornerHourly') },
    { id: 'daily' as const, label: t('panel.cornerDaily') },
  ]
})

const selectCorner = (id: WeatherCornerMode) => {
  weatherCorner.value = id
}

const contentVisible = ref(false)
const isFullscreen = ref(isFullscreenActive())
let stopFullscreenListen: (() => void) | undefined
let lastFullscreenTapAt = 0

// 股票行情选项
const availableStockOptions = ref<StockItem[]>([])
const isLoadingStocks = ref(false)
const stockLoadError = ref<string | null>(null)
const stockOptionsWithSelected = computed(() => {
  const map = new Map<string, StockItem>()
  for (const opt of availableStockOptions.value) {
    map.set(opt.value, opt)
  }
  for (const key of numericalStocks.value || []) {
    if (!map.has(key)) {
      map.set(key, {
        value: key,
        name: key.replace(/^stocks:|^fx:/, ''),
        price: '--',
        fullTitle: key,
      })
    }
  }
  return Array.from(map.values())
})

const loadStockOptions = async () => {
  if (props.styleId !== 'numerical') return
  isLoadingStocks.value = true
  stockLoadError.value = null
  try {
    const data = await fetchGlanceMenu()
    availableStockOptions.value = extractStockItems(data.menu)
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : t('panel.stockNetworkError')
    stockLoadError.value = t('panel.stockApiError', { msg })
  } finally {
    isLoadingStocks.value = false
  }
}

const syncFullscreenState = () => {
  isFullscreen.value = isFullscreenActive()
}

const showHomeScreenGuide = async () => {
  await ElMessageBox.alert(
    t('panel.fullscreenGuide'),
    t('panel.fullscreenGuideTitle'),
    {
      confirmButtonText: t('common.confirm'),
      customClass: 'fullscreen-guide-box',
    },
  )
}

const toggleFullscreen = async () => {
  if (isStandaloneDisplay()) {
    ElMessage.success(t('panel.alreadyFullscreen'))
    syncFullscreenState()
    return
  }

  if (!supportsNativeFullscreen()) {
    await showHomeScreenGuide()
    return
  }

  try {
    if (isFullscreenActive()) {
      await exitAppFullscreen()
    } else {
      await requestAppFullscreen()
    }
  } catch {
    await showHomeScreenGuide()
  } finally {
    syncFullscreenState()
  }
}

const onFullscreenTap = () => {
  const now = Date.now()
  if (now - lastFullscreenTapAt < 400) return
  lastFullscreenTapAt = now
  void toggleFullscreen()
}

onMounted(() => {
  if (props.styleId === 'numerical') {
    void loadStockOptions()
  }
  requestAnimationFrame(() => {
    contentVisible.value = true
  })
  stopFullscreenListen = onFullscreenChange(syncFullscreenState)
})

onBeforeUnmount(() => {
  stopFullscreenListen?.()
})

const brightnessPercent = computed({
  get: () => Math.round(clampOpacity(brightness.value) * 100),
  set: (percent: number) => {
    brightness.value = clampOpacity(percent / 100)
  },
})

const selectColor = (index: number) => {
  selectedColorIndex.value = index
}
</script>

<style scoped>
.color-panel-overlay {
  position: absolute;
  inset: 0;
  z-index: 10;
}

.settings-btn {
  position: absolute;
  top: 5%;
  right: 5%;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(40, 40, 40, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: rgba(255, 255, 255, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.panel-content {
  position: absolute;
  bottom: 8%;
  left: 50%;
  transform: translateX(-50%) translateY(16px);
  opacity: 0;
  transition: opacity 0.3s ease, transform 0.3s ease;
  width: min(88vw, 480px);
  max-height: 84vh;
  max-height: 84dvh;
  overflow-y: auto;
  scrollbar-width: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.panel-content::-webkit-scrollbar {
  display: none;
}

.panel-content.visible {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

.tool-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
}

.tool-row:not(.is-weather) .brightness-row {
  width: 100%;
}

.tool-row.is-weather {
  flex-wrap: nowrap;
}

.tool-row.is-weather .brightness-row {
  flex: 1;
  min-width: 0;
  width: auto;
}

.tool-row.is-weather .fullscreen-btn {
  width: 48px;
  height: 48px;
}

.brightness-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  background: rgba(30, 30, 30, 0.80);
  border-radius: 20px;
  padding: 10px 16px;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-sizing: border-box;
}

.brightness-icon {
  color: rgba(255, 255, 255, 0.7);
  flex-shrink: 0;
}

.brightness-slider {
  flex: 1;
}

.corner-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  background: rgba(30, 30, 30, 0.80);
  border-radius: 20px;
  padding: 10px 12px;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-sizing: border-box;
}

.corner-panel-title {
  padding: 0 4px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
  font-weight: 500;
}

.corner-options {
  display: flex;
  gap: 6px;
}

.corner-option {
  flex: 1;
  min-width: 0;
  border: 0;
  border-radius: 12px;
  padding: 8px 4px;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.82);
  font-size: 13px;
  line-height: 1.2;
  cursor: pointer;
}

.corner-option.on {
  background: rgba(255, 255, 255, 0.92);
  color: #111;
}

.numerical-weather-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  background: rgba(30, 30, 30, 0.80);
  border-radius: 20px;
  padding: 10px 14px;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-sizing: border-box;
}

.numerical-weather-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.weather-setup-link {
  border: 0;
  padding: 0;
  background: none;
  color: #8ecbff;
  font-size: 12px;
  line-height: 1.2;
  text-decoration: underline;
  cursor: pointer;
}

.numerical-weather-slot-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.numerical-slot-label {
  flex-shrink: 0;
  min-width: 2.6em;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.65);
}

.numerical-slot-options {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  flex: 1;
  min-width: 0;
}

.numerical-slot-option {
  border: 0;
  border-radius: 10px;
  padding: 5px 9px;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.85);
  font-size: 12px;
  line-height: 1.2;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, opacity 0.15s ease;
}

.numerical-slot-option.on {
  background: rgba(255, 255, 255, 0.92);
  color: #111;
}

.numerical-slot-option.locked,
.numerical-slot-option:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.stock-panel-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  background: rgba(30, 30, 30, 0.80);
  border-radius: 20px;
  padding: 10px 16px;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-sizing: border-box;
}

.stock-panel-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.stock-panel-title {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
  font-weight: 500;
}

.stock-panel-count {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.45);
}

.stock-panel-select {
  width: 100%;
}

.stock-error-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: rgba(255, 73, 73, 0.15);
  border-radius: 4px;
  padding: 4px 8px;
}

.stock-error-msg {
  font-size: 11px;
  color: #ff8a8a;
}

.retry-btn {
  font-size: 11px;
  color: #fff;
  background: rgba(255, 255, 255, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 4px;
  padding: 1px 6px;
  cursor: pointer;
}

.stock-option-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  gap: 12px;
}

.option-name {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.option-price {
  color: rgba(255, 255, 255, 0.55);
  font-size: 12px;
  white-space: nowrap;
}

.color-row-wrap {
  --color-dot-size: clamp(22px, 3vw, 40px);
  --color-row-size: calc(var(--color-dot-size) + 26px);
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
}

.color-row {
  display: flex;
  overflow-x: auto;
  gap: 4px;
  padding: 10px 12px;
  background: rgba(30, 30, 30, 0.80);
  border-radius: 24px;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
}

.color-row::-webkit-scrollbar {
  display: none;
}

.fullscreen-btn {
  flex-shrink: 0;
  width: max(40px, 8vw);
  height: max(40px, 8vw);
  border-radius: 50%;
  background: rgba(30, 30, 30, 0.80);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: rgba(255, 255, 255, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  padding: 0;
}

.color-row-wrap .fullscreen-btn {
  width: var(--color-row-size);
  height: var(--color-row-size);
  box-sizing: border-box;
}

.color-row-wrap .fullscreen-btn svg {
  width: 40%;
  height: 40%;
}

.color-dot-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 3px;
  border-radius: 50%;
  flex-shrink: 0;
  transition: box-shadow 0.2s ease;
}

.color-dot-wrapper.selected {
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.9);
}

.color-dot {
  width: var(--color-dot-size);
  height: var(--color-dot-size);
  border-radius: 50%;
  cursor: pointer;
  box-shadow: inset 0 0 0 3px rgba(0, 0, 0, 0.12);
}
</style>
