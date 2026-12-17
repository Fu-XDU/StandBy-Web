<template>
  <section class="weather-settings">
    <div class="setting-row">
      <span class="setting-label">天气</span>
    </div>

    <div class="unit-row">
      <span class="field-label">单位</span>
      <div class="unit-toggle" role="group" aria-label="单位制">
        <button type="button" :class="{ on: weatherUnit === 'metric' }" @click="weatherUnit = 'metric'">公制</button>
        <button type="button" :class="{ on: weatherUnit === 'imperial' }" @click="weatherUnit = 'imperial'">英制</button>
      </div>
    </div>

    <p class="hint">您的API KEY是安全的，不会离开本地浏览器，相关网络请求会直达天气服务提供商</p>

    <form class="credential-form" @submit.prevent="verifyKey">
      <div class="credential-row">
        <div class="field">
          <span class="field-label">
            API Host
            <el-tooltip trigger="hover" placement="top" effect="dark" popper-class="weather-help">
              <template #content>
                在
                <a
                  href="https://console.qweather.com/setting?lang=zh"
                  target="_blank"
                  rel="noopener noreferrer"
                >这里</a>
                获取
              </template>
              <button type="button" class="help-mark" aria-label="如何获取 API Host">?</button>
            </el-tooltip>
          </span>
          <input
            v-model="apiHost"
            class="field-input"
            type="text"
            autocomplete="off"
            spellcheck="false"
            placeholder="abc.qweatherapi.com"
            aria-label="API Host"
            :disabled="credentialReady"
          />
        </div>
        <div class="field">
          <span class="field-label">
            API KEY
            <el-tooltip trigger="hover" placement="top" effect="dark" popper-class="weather-help">
              <template #content>
                在
                <a
                  href="https://console.qweather.com/project?lang=zh"
                  target="_blank"
                  rel="noopener noreferrer"
                >这里</a>
                创建应用并获取
              </template>
              <button type="button" class="help-mark" aria-label="如何获取 API KEY">?</button>
            </el-tooltip>
          </span>
          <input
            v-model="apiKey"
            class="field-input"
            type="password"
            autocomplete="new-password"
            spellcheck="false"
            placeholder="控制台里的 API KEY"
            aria-label="API KEY"
            :disabled="credentialReady"
          />
        </div>
      </div>
      <div class="action-row">
        <span v-if="credentialReady" class="verified-tag">API KEY 验证通过</span>
        <button v-else class="action-btn" type="submit" :disabled="verifying || !canVerify">
          {{ verifying ? '验证中…' : '验证' }}
        </button>
        <button v-if="credentialReady" class="action-btn" type="button" @click="confirmClear">
          清除已存储的API信息
        </button>
        <p v-if="verifyError" class="status error">{{ verifyError }}</p>
        <p v-else-if="needsReverify" class="status error">本地保存的 API 信息已变化，请重新验证</p>
      </div>
    </form>

    <div class="city-block">
      <div class="city-row">
        <p v-if="selectedCity" class="selected-city">
          已选城市：{{ selectedCity.name }}<span v-if="citySubtitle(selectedCity)"> · {{ citySubtitle(selectedCity) }}</span>
        </p>
        <button class="action-btn" type="button" :disabled="!credentialReady" @click="openCityPicker">
          {{ selectedCity ? '更改' : '选择城市' }}
        </button>
      </div>
      <p v-if="!credentialReady" class="hint">API KEY 验证通过后才能选择城市</p>
    </div>

    <div v-if="cityPickerOpen" class="city-picker-backdrop" @click.self="closeCityPicker">
      <div class="city-picker" role="dialog" aria-modal="true" aria-label="选择城市" @keydown.esc="closeCityPicker">
        <div class="picker-header">
          <span class="picker-title">{{ selectedCity ? '更改城市' : '选择城市' }}</span>
          <button class="picker-close" type="button" aria-label="关闭" @click="closeCityPicker">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <form class="city-form" @submit.prevent="searchCities">
          <input
            ref="cityInput"
            v-model="cityQuery"
            class="field-input"
            type="text"
            maxlength="40"
            autocomplete="off"
            spellcheck="false"
            placeholder="输入城市"
            aria-label="城市"
          />
          <button class="action-btn" type="submit" :disabled="searching || !cityQuery.trim()">
            {{ searching ? '查询中…' : '查询' }}
          </button>
        </form>
        <p v-if="searchError" class="status error">{{ searchError }}</p>
        <div v-if="cities.length" class="city-list" role="listbox" aria-label="城市列表">
          <button
            v-for="city in cities"
            :key="city.id"
            type="button"
            class="city-option"
            role="option"
            :class="{ selected: pendingCity?.id === city.id }"
            :aria-selected="pendingCity?.id === city.id"
            @click="pickCity(city)"
          >
            <span class="city-name">{{ city.name }}</span>
            <span v-if="citySubtitle(city)" class="city-meta">{{ citySubtitle(city) }}</span>
          </button>
        </div>
        <div class="picker-footer">
          <p v-if="pendingCity" class="pending-city">
            将选择：{{ pendingCity.name }}<span v-if="citySubtitle(pendingCity)"> · {{ citySubtitle(pendingCity) }}</span>
          </p>
          <div class="picker-actions">
            <button class="action-btn" type="button" @click="closeCityPicker">取消</button>
            <button class="action-btn primary" type="button" :disabled="!pendingCity" @click="confirmCity">
              确定
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, h, nextTick, ref, useTemplateRef, watch } from 'vue'
import { ElMessageBox } from 'element-plus'
import { QWeather, QWeatherError, type CityLocation } from '@/lib/qweather'
import { weatherForecast } from '@/composables/useWeatherForecast'
import { useWeatherSettings } from '@/composables/useWeatherSettings'
import { WEATHER_FORECAST_CACHE_KEY } from '@/lib/weatherForecastCache'
import { weatherUnit } from './weather/useWeatherUnits'

/** 北京的 LocationID，用来试拉一次逐小时预报。 */
const BEIJING_LOCATION_ID = '101010100'

const {
  apiHost,
  apiKey,
  credentialReady,
  needsReverify,
  selectedCity,
  acceptCredential,
  clearStoredCredential,
  readStoredCredential,
} = useWeatherSettings()

const verifying = ref(false)
const verifyError = ref('')
const cityPickerOpen = ref(false)
const cityQuery = ref('')
const searching = ref(false)
const searchError = ref('')
const cities = ref<CityLocation[]>([])
const pendingCity = ref<CityLocation | null>(null)
const cityInput = useTemplateRef<HTMLInputElement>('cityInput')

const canVerify = computed(() => apiHost.value.trim() !== '' && apiKey.value.trim() !== '')

watch([apiHost, apiKey], () => {
  verifyError.value = ''
  if (!credentialReady.value) closeCityPicker()
})

watch(credentialReady, (ready) => {
  if (!ready) closeCityPicker()
})

function citySubtitle(city: CityLocation): string {
  const parts = [city.adm2, city.adm1, city.country].filter((part, index, all) => {
    return !!part && part !== city.name && all.indexOf(part) === index
  })
  return parts.join(' · ')
}

function errorText(error: unknown): string {
  if (error instanceof QWeatherError) return error.detail || error.title
  if (error instanceof Error && error.message) return error.message
  return '请求失败'
}

async function verifyKey() {
  const host = apiHost.value.trim()
  const key = apiKey.value.trim()
  apiHost.value = host
  apiKey.value = key
  if (!host || !key) {
    verifyError.value = '请填写 API Host 和 API KEY'
    return
  }

  verifying.value = true
  verifyError.value = ''
  try {
    const client = new QWeather({ host, key })
    await client.weather.hourly({
      hours: '24h',
      location: BEIJING_LOCATION_ID,
      lang: 'zh',
    })
    acceptCredential(host, key)
  } catch (error) {
    verifyError.value = errorText(error)
  } finally {
    verifying.value = false
  }
}

async function confirmClear() {
  try {
    await ElMessageBox.confirm(
      h('div', { style: 'line-height: 1.6' }, [
        h('p', { style: 'margin: 0 0 8px' }, '将清除本地保存的 API Host、API KEY，以及已选城市和天气缓存。'),
        h('p', { style: 'margin: 0' }, '您的API KEY是安全的，清除后将不在本地浏览器有任何保留'),
      ]),
      '清除已存储的API信息',
      {
        confirmButtonText: '清除',
        cancelButtonText: '取消',
        type: 'warning',
      },
    )
  } catch {
    return
  }
  clearStoredCredential()
  selectedCity.value = null
  weatherForecast.value = null
  localStorage.removeItem(WEATHER_FORECAST_CACHE_KEY)
  // 城市同步会先把 null 写回 localStorage，下一拍再删掉这个键。
  void nextTick(() => localStorage.removeItem('weatherSelectedCity'))
  closeCityPicker()
}

function openCityPicker() {
  if (!credentialReady.value) return
  cityQuery.value = ''
  cities.value = []
  pendingCity.value = null
  searchError.value = ''
  cityPickerOpen.value = true
  nextTick(() => cityInput.value?.focus())
}

function closeCityPicker() {
  cityPickerOpen.value = false
  cityQuery.value = ''
  cities.value = []
  pendingCity.value = null
  searchError.value = ''
}

function pickCity(city: CityLocation) {
  pendingCity.value = city
}

function confirmCity() {
  if (!pendingCity.value) return
  selectedCity.value = pendingCity.value
  closeCityPicker()
}

async function searchCities() {
  if (!cityPickerOpen.value || searching.value) return
  const credential = readStoredCredential()
  if (!credential) return
  const location = cityQuery.value.trim()
  cityQuery.value = location
  if (!location) {
    searchError.value = '请输入城市'
    cities.value = []
    return
  }

  searching.value = true
  searchError.value = ''
  cities.value = []
  pendingCity.value = null
  try {
    const client = new QWeather({ host: credential.host, key: credential.key })
    const result = await client.geo.cityLookup({ location, lang: 'zh', number: 10 })
    cities.value = result.location ?? []
    if (!cities.value.length) searchError.value = '没有找到城市'
  } catch (error) {
    searchError.value = errorText(error)
  } finally {
    searching.value = false
  }
}
</script>

<style scoped>
.weather-settings {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-bottom: 6px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0 4px;
}

.unit-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 0 8px;
}

.unit-toggle {
  display: flex;
  padding: 2px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.06);
}

.unit-toggle button {
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.55);
  font-size: 13px;
  line-height: 1;
  padding: 6px 14px;
  border-radius: 6px;
  cursor: pointer;
}

.unit-toggle button.on {
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
}

.setting-label {
  font-size: 15px;
  color: rgba(255, 255, 255, 0.85);
}

.credential-form,
.city-block,
.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.credential-row {
  display: flex;
  gap: 12px;
}

.credential-row .field {
  flex: 1;
  min-width: 0;
}

.field-label,
.hint {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.45);
}

.field-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.help-mark {
  width: 16px;
  height: 16px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: transparent;
  color: rgba(255, 255, 255, 0.7);
  font-size: 11px;
  line-height: 14px;
  cursor: pointer;
}

.hint,
.status,
.selected-city {
  margin: 0;
}

.field-input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.06);
  color: #fff;
  font-size: 14px;
  outline: none;
}

.field-input:focus {
  border-color: rgba(138, 180, 248, 0.85);
}

.field-input:disabled {
  opacity: 0.72;
  cursor: not-allowed;
  color: rgba(255, 255, 255, 0.55);
}

.action-row,
.city-row,
.city-form {
  display: flex;
  align-items: center;
  gap: 10px;
}

.city-form .field-input {
  flex: 1;
  min-width: 0;
  width: auto;
}

.action-btn {
  flex-shrink: 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 8px;
  padding: 8px 14px;
  cursor: pointer;
}

.action-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.action-btn.primary {
  color: #0b1220;
  background: #8ab4f8;
  border-color: #8ab4f8;
}

.verified-tag {
  flex-shrink: 0;
  font-size: 12px;
  line-height: 1;
  color: #8fd4a8;
  border: 1px solid rgba(143, 212, 168, 0.5);
  background: rgba(143, 212, 168, 0.12);
  border-radius: 999px;
  padding: 6px 10px;
}

.status {
  font-size: 13px;
  line-height: 1.45;
}

.status.ok {
  color: #8fd4a8;
}

.status.error {
  color: #ff8a80;
}

.selected-city {
  font-size: 13px;
  line-height: 1.45;
  color: rgba(255, 255, 255, 0.75);
}

.city-block {
  padding-top: 8px;
}

.city-picker-backdrop {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.45);
}

.city-picker {
  width: min(420px, 100%);
  max-height: min(520px, calc(100vh - 48px));
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(28, 28, 30, 0.98);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.45);
}

.picker-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.picker-title {
  font-size: 16px;
  font-weight: 600;
  color: #fff;
}

.picker-close {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.city-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
}

.city-option {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
  color: #fff;
  cursor: pointer;
}

.city-option.selected {
  border-color: rgba(138, 180, 248, 0.9);
  background: rgba(138, 180, 248, 0.14);
}

.city-name {
  font-size: 14px;
}

.city-meta {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.45);
}

.picker-footer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 4px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.pending-city {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: rgba(255, 255, 255, 0.75);
}

.picker-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>

<style>
.weather-help a {
  color: #8ab4f8;
}
</style>
