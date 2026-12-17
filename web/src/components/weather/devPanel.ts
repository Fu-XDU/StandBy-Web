import { computed, ref } from 'vue'

const STORAGE_KEY = 'standbyWeatherDev'

function readUnlocked(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

const unlocked = ref(readUnlocked())

/** 开发构建始终展示；正式环境要在控制台执行 standbyWeatherDebug() 才展示。 */
export const showWeatherDevPanel = computed(() => import.meta.env.DEV || unlocked.value)

function setUnlocked(on: boolean) {
  unlocked.value = on
  try {
    if (on) localStorage.setItem(STORAGE_KEY, '1')
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 无法写本地存储时，只在当前页面内存里生效。
  }
}

declare global {
  interface Window {
    standbyWeatherDebug: (on?: boolean) => boolean
  }
}

window.standbyWeatherDebug = (on = true) => {
  setUnlocked(on)
  return showWeatherDevPanel.value
}
