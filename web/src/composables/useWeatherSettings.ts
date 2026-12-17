import { ref } from 'vue'
import type { CityLocation } from '@/lib/qweather'
import { useLocalStorageSync } from '@/composables/useLocalStorageSync'
import { md5 } from '@/utils/md5'

const HOST_KEY = 'weatherApiHost'
const KEY_KEY = 'weatherApiKey'
const MD5_KEY = 'weatherApiMd5'

/** 只存在本机，不进入远程同步。验证通过后才写入。 */
const apiHost = ref('')
const apiKey = ref('')
const credentialReady = ref(false)
/** 本地 MD5 和 Host、KEY 对不上，需要用户重新验证。 */
const needsReverify = ref(false)
const selectedCity = ref<CityLocation | null>(null)

function parseCity(value: unknown): CityLocation | null {
  if (!value || typeof value !== 'object') return null
  const city = value as Partial<CityLocation>
  if (typeof city.id !== 'string' || !city.id || typeof city.name !== 'string' || !city.name) return null
  return city as CityLocation
}

useLocalStorageSync('weatherSelectedCity', selectedCity, { parser: parseCity })

function readString(key: string): string {
  const raw = localStorage.getItem(key)
  if (raw === null) return ''
  try {
    const parsed = JSON.parse(raw) as unknown
    return typeof parsed === 'string' ? parsed : ''
  } catch {
    return ''
  }
}

function writeString(key: string, value: string) {
  localStorage.setItem(key, JSON.stringify(value))
}

/** Host 与 KEY 用换行隔开，避免两段内容粘在一起后分不清边界。 */
export function weatherCredentialDigest(host: string, key: string): string {
  return md5(`${host}\n${key}`)
}

function migrateLegacyKeys() {
  if (localStorage.getItem(KEY_KEY) === null) {
    const previous = localStorage.getItem('weatherApiToken')
    if (previous !== null) {
      localStorage.setItem(KEY_KEY, previous)
      localStorage.removeItem('weatherApiToken')
    }
  }
  const host = readString(HOST_KEY)
  const key = readString(KEY_KEY)
  const verifiedHost = readString('weatherVerifiedHost')
  const verifiedKey = readString('weatherVerifiedKey') || readString('weatherVerifiedToken')
  if (!readString(MD5_KEY) && host && key && host === verifiedHost && key === verifiedKey) {
    writeString(MD5_KEY, weatherCredentialDigest(host, key))
  }
  localStorage.removeItem('weatherVerifiedHost')
  localStorage.removeItem('weatherVerifiedKey')
  localStorage.removeItem('weatherVerifiedToken')
}

/**
 * 从本地读取 API Host 和 API KEY，并核对 MD5。
 * 一致才当作已验证；不一致就清掉 MD5，视为未验证，调用方不要发请求。
 */
export function readStoredCredential(): { host: string; key: string } | null {
  migrateLegacyKeys()
  const host = readString(HOST_KEY)
  const key = readString(KEY_KEY)
  const storedDigest = readString(MD5_KEY)
  const digest = weatherCredentialDigest(host, key)
  if (host && key && storedDigest === digest) {
    apiHost.value = host
    apiKey.value = key
    credentialReady.value = true
    needsReverify.value = false
    return { host, key }
  }

  if (storedDigest) {
    localStorage.removeItem(MD5_KEY)
    needsReverify.value = true
  }
  apiHost.value = host
  apiKey.value = key
  credentialReady.value = false
  return null
}

function acceptCredential(host: string, key: string) {
  writeString(HOST_KEY, host)
  writeString(KEY_KEY, key)
  writeString(MD5_KEY, weatherCredentialDigest(host, key))
  apiHost.value = host
  apiKey.value = key
  credentialReady.value = true
  needsReverify.value = false
}

function clearStoredCredential() {
  localStorage.removeItem(HOST_KEY)
  localStorage.removeItem(KEY_KEY)
  localStorage.removeItem(MD5_KEY)
  apiHost.value = ''
  apiKey.value = ''
  credentialReady.value = false
  needsReverify.value = false
}

readStoredCredential()

export function useWeatherSettings() {
  return {
    apiHost,
    apiKey,
    credentialReady,
    needsReverify,
    selectedCity,
    acceptCredential,
    clearStoredCredential,
    readStoredCredential,
  }
}
