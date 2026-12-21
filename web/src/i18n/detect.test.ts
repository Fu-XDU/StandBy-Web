import assert from 'node:assert/strict'
import { matchLocale, resolveLocale } from './locales'

assert.equal(matchLocale('en-US'), 'en')
assert.equal(matchLocale('en-GB'), 'en')
assert.equal(matchLocale('ja-JP'), 'ja')
assert.equal(matchLocale('ja'), 'ja')
assert.equal(matchLocale('zh-CN'), 'zh-CN')
assert.equal(matchLocale('zh-Hans'), 'zh-CN')
assert.equal(matchLocale('zh-SG'), 'zh-CN')
assert.equal(matchLocale('zh'), 'zh-CN')
assert.equal(matchLocale('zh-TW'), 'zh-TW')
assert.equal(matchLocale('zh-HK'), 'zh-TW')
assert.equal(matchLocale('zh-Hant'), 'zh-TW')
assert.equal(matchLocale('zh-Hant-TW'), 'zh-TW')
assert.equal(matchLocale('fr-FR'), null)
assert.equal(matchLocale('ko-KR'), null)

assert.equal(resolveLocale(['fr-FR', 'ja-JP', 'en-US']), 'ja')
assert.equal(resolveLocale(['zh-TW', 'en']), 'zh-TW')
assert.equal(resolveLocale(['zh-CN']), 'zh-CN')
assert.equal(resolveLocale(['ko-KR', 'fr']), 'en')
assert.equal(resolveLocale([]), 'en')

console.log('i18n detect ok')
