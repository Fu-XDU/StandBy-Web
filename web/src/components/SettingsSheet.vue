<template>
  <div class="settings-sheet" :class="{ visible: sheetVisible }">
    <div class="sheet-header">
      <button class="close-btn" @click="$emit('close')" :aria-label="t('common.close')">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"
             stroke-linecap="round">
          <line x1="18" y1="6" x2="6" y2="18"/>
          <line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
      <span class="sheet-title">{{ t('settings.title') }}</span>
    </div>

    <div class="sheet-body">
      <div class="setting-row">
        <span class="setting-label">{{ t('settings.language') }}</span>
        <el-select
            :model-value="preference"
            size="small"
            class="language-select"
            @change="onLanguageChange"
        >
          <el-option :label="t('settings.languageAuto')" value="auto"/>
          <el-option
              v-for="item in locales"
              :key="item.id"
              :label="item.nativeName"
              :value="item.id"
          />
        </el-select>
      </div>

      <div class="divider"/>

      <div class="setting-row">
        <span class="setting-label">{{ t('settings.nightMode') }}</span>
        <el-switch
            v-model="autoNightMode"
            style="--el-switch-on-color: #ff4949; --el-switch-off-color: #4C4D4F"
        />
      </div>
      <div v-if="autoNightMode" class="setting-sub">
        <span class="sub-label">{{ t('settings.timeRange') }}</span>
        <el-time-picker v-model="nightModeRange[0]" size="small" arrow-control :placeholder="t('settings.start')"
                        class="time-picker" :clearable="false"/>
        <span class="time-sep">—</span>
        <el-time-picker v-model="nightModeRange[1]" size="small" arrow-control :placeholder="t('settings.end')"
                        class="time-picker" :clearable="false"/>
      </div>

      <div class="divider"/>

      <div class="setting-row">
        <span class="setting-label">{{ t('settings.autoInvisible') }}</span>
        <el-switch
            v-model="autoInvisible"
            style="--el-switch-on-color: #ff4949; --el-switch-off-color: #4C4D4F"
        />
      </div>
      <div v-if="autoInvisible" class="setting-sub">
        <span class="sub-label">{{ t('settings.timeRange') }}</span>
        <el-time-picker v-model="invisibleRange[0]" size="small" :placeholder="t('settings.start')"
                        class="time-picker" :clearable="false"/>
        <span class="time-sep">—</span>
        <el-time-picker v-model="invisibleRange[1]" size="small" :placeholder="t('settings.end')"
                        class="time-picker" :clearable="false"/>
      </div>

      <div class="divider"/>

      <div class="setting-row">
        <span class="setting-label">{{ t('settings.invisibleDay') }}</span>
        <el-switch
            v-model="invisibleDayEnable"
            style="--el-switch-on-color: #ff4949; --el-switch-off-color: #4C4D4F"
        />
      </div>
      <div v-if="invisibleDayEnable" class="setting-sub weekday-row">
        <el-checkbox-button
            v-for="(_, index) in invisibleDay"
            :key="index"
            v-model="invisibleDay[index]"
            :label="weekLabels[index]"
            size="small"
        />
      </div>

      <div class="divider"/>

      <WeatherSettings />

      <div class="divider"/>

      <div class="setting-row">
        <span class="setting-label">{{ t('settings.remoteControl') }}</span>
        <el-switch
            v-model="remoteControlEnabled"
            style="--el-switch-on-color: #ff4949; --el-switch-off-color: #4C4D4F"
        />
      </div>

      <div v-if="remoteControlEnabled" class="device-section">
        <div class="setting-row device-row">
          <span class="setting-label">{{ t('settings.deviceId') }}</span>
          <div class="device-id-actions">
            <code class="device-id">{{ deviceId }}</code>
            <button class="reset-btn" type="button" @click="confirmResetDeviceId">{{ t('common.reset') }}</button>
          </div>
        </div>
        <p class="device-hint">
          {{ t('settings.remoteHint') }}
        </p>
        <button
            class="device-link"
            type="button"
            @click="copyRemoteUrl"
        >{{ remoteControlUrl }}</button>
        <p v-if="copyHint" class="copy-hint">{{ copyHint }}</p>
      </div>

      <footer class="footer">
        <a :href="`${repoUrl}/commit/${commitHash}`" target="_blank" rel="noopener noreferrer">
          Commit: {{ commitHash }}
        </a>
        <p>Build time: {{ buildTime }}</p>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import {computed, onMounted, ref} from 'vue'
import {ElMessage, ElMessageBox} from 'element-plus'
import WeatherSettings from './WeatherSettings.vue'
import {triggerRemoteSync, useFloatConfig} from '@/composables/useFloatConfig'
import {
  buildRemoteControlUrl,
  registerDevice,
  resetDeviceId,
  useDeviceId,
} from '@/composables/useRemoteDevice'
import {tm, useI18n, type LocalePreference} from '@/i18n'

defineEmits<{ close: [] }>()

const {
  autoNightMode,
  nightModeRange,
  autoInvisible,
  invisibleRange,
  invisibleDayEnable,
  invisibleDay,
  remoteControlEnabled,
} = useFloatConfig()
const deviceId = useDeviceId()
const remoteControlUrl = computed(() => buildRemoteControlUrl(deviceId.value))
const copyHint = ref('')
const {t, preference, locales, setLocalePreference, locale} = useI18n()
const weekLabels = computed(() => {
  void locale.value
  return tm<string[]>('settings.weekdays')
})

const onLanguageChange = (value: LocalePreference) => {
  setLocalePreference(value)
}

const repoUrl = __REPO_URL__
const commitHash = __COMMIT_HASH__
const buildTime = __BUILD_TIME__

const sheetVisible = ref(false)

const copyRemoteUrl = async () => {
  copyHint.value = ''
  try {
    await navigator.clipboard.writeText(remoteControlUrl.value)
    copyHint.value = t('settings.copied')
  } catch {
    copyHint.value = t('settings.copyFailed')
  }
}

const confirmResetDeviceId = async () => {
  try {
    await ElMessageBox.confirm(
        t('settings.resetConfirm'),
        t('settings.resetTitle'),
        {
          confirmButtonText: t('common.reset'),
          cancelButtonText: t('common.cancel'),
          type: 'warning',
        },
    )
  } catch {
    return
  }

  const newId = resetDeviceId()
  try {
    await registerDevice(newId)
    triggerRemoteSync()
    ElMessage.success(t('settings.resetSuccess'))
  } catch {
    ElMessage.warning(t('settings.resetRegisterFailed'))
  }
}

onMounted(() => {
  requestAnimationFrame(() => {
    sheetVisible.value = true
  })
})
</script>

<style scoped>
.settings-sheet {
  position: fixed;
  inset: 0;
  z-index: 20;
  background: rgba(18, 18, 18, 0.97);
  display: flex;
  flex-direction: column;
  transform: translateY(100%);
  transition: transform 0.4s cubic-bezier(0.32, 0.72, 0, 1);
  overflow: hidden;
}

.settings-sheet.visible {
  transform: translateY(0);
}

.sheet-header {
  display: flex;
  align-items: center;
  padding: 16px 20px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  margin-right: 12px;
}

.sheet-title {
  font-size: 17px;
  font-weight: 600;
  color: #fff;
}

.sheet-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0;
}

.setting-label {
  font-size: 15px;
  color: rgba(255, 255, 255, 0.85);
}

.setting-sub {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0 10px 4px;
  flex-wrap: wrap;
}

.weekday-row {
  gap: 6px;
}

.sub-label {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.45);
  white-space: nowrap;
}

.language-select {
  width: 148px;
}

.time-picker {
  width: 130px;
}

.time-sep {
  color: rgba(255, 255, 255, 0.4);
  font-size: 14px;
}

.divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.06);
  margin: 4px 0;
}

.device-row {
  flex-wrap: wrap;
  gap: 6px;
  align-items: flex-start;
}

.device-id-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  max-width: 62vw;
}

.reset-btn {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.65);
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 6px;
  padding: 4px 10px;
  cursor: pointer;
}

.reset-btn:hover {
  background: rgba(255, 255, 255, 0.12);
}

.device-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 6px 0 4px;
}

.device-hint {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: rgba(255, 255, 255, 0.5);
}

.device-link {
  font-size: 12px;
  line-height: 1.5;
  color: #8ab4f8;
  word-break: break-all;
  user-select: all;
  text-decoration: none;
  text-align: left;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
}

.device-link:hover {
  text-decoration: underline;
}

.copy-hint {
  margin: 0;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.45);
}

.device-id {
  font-size: 12px;
  color: #8ab4f8;
  word-break: break-all;
  user-select: all;
  text-align: right;
}

.footer {
  margin-top: auto;
  padding-top: 24px;
  text-align: center;
  font-size: 12px;
  color: #555;
}

.footer a {
  color: #555;
  text-decoration: none;
}
</style>
