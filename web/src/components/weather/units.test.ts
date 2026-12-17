import assert from 'node:assert/strict'
import { formatTemperature, formatVisibility, formatWindSpeed, parseWeatherUnit } from './units'

assert.equal(parseWeatherUnit('imperial'), 'imperial')
assert.equal(parseWeatherUnit('metric'), 'metric')
assert.equal(parseWeatherUnit('other'), 'metric')

assert.equal(formatTemperature(0, 'metric'), 0)
assert.equal(formatTemperature(20, 'metric'), 20)
assert.equal(formatTemperature(0, 'imperial'), 32)
assert.equal(formatTemperature(18, 'imperial'), 64)
assert.equal(formatTemperature(100, 'imperial'), 212)
assert.equal(formatTemperature(-40, 'imperial'), -40)

assert.equal(formatWindSpeed(9, 'metric'), '9km/h')
assert.equal(formatWindSpeed(9, 'imperial'), '6mile/h')
assert.equal(formatWindSpeed(1.609344, 'imperial'), '1mile/h')

assert.equal(formatVisibility(16, 'metric'), '16km')
assert.equal(formatVisibility(16, 'imperial'), '10mile')
assert.equal(formatVisibility(1.609344, 'imperial'), '1mile')

console.log('weather units ok')
