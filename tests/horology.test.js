import { test } from 'node:test'
import assert from 'node:assert/strict'
import { houseTime } from '../public/horology.js'

test('house time is shared across guest locales, daylight changes and suspended tabs', () => {
  const read = (iso) => houseTime(Date.parse(iso))
  assert.equal(read('2026-03-08T07:59:59Z').label, '1:59 AM CT')
  assert.equal(read('2026-03-08T08:00:00Z').label, '3:00 AM CT')
  assert.equal(read('2026-11-01T06:59:59Z').label, '1:59 AM CT')
  assert.equal(read('2026-11-01T07:00:00Z').label, '1:00 AM CT')
  const noon = read('2026-12-12T18:00:00Z')
  assert.equal(noon.label, '12:00 PM CT')
  assert.equal(noon.hour, 0)
  assert.equal(noon.hand, 0)
  const half = read('2026-12-12T21:30:00Z')
  assert.ok(Math.abs(half.hour - (7 * Math.PI) / 12) < 1e-9)
  assert.ok(Math.abs(half.hand - Math.PI) < 1e-9)
  const midnight = read('2026-07-03T05:00:00Z')
  assert.equal(midnight.label, '12:00 AM CT')
  assert.equal(midnight.hour, 0)
})
