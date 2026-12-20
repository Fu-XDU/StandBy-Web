import assert from 'node:assert/strict'
import { suggestedCornerView } from './cornerSuggest'

assert.equal(suggestedCornerView(6, 6, 18), 'today')
assert.equal(suggestedCornerView(13 + 59 / 60, 6, 18), 'today')
assert.equal(suggestedCornerView(14, 6, 18), 'hourly')
assert.equal(suggestedCornerView(17 + 59 / 60, 6, 18), 'hourly')
assert.equal(suggestedCornerView(18, 6, 18), 'daily')
assert.equal(suggestedCornerView(23.5, 6, 18), 'daily')
assert.equal(suggestedCornerView(5 + 59 / 60, 6, 18), 'daily')

// 日落早于 14:00 时，日落后不再进入小时预报。
assert.equal(suggestedCornerView(13.5, 6, 13), 'daily')
assert.equal(suggestedCornerView(12, 6, 13), 'today')

console.log('weather corner suggest ok')
