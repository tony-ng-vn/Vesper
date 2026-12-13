import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { start } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'

const { openings } = JSON.parse(readFileSync(new URL('../docs/checks/loadstone.json', import.meta.url)))
const users = { left: {}, right: {} }
function review(seat, first, mine, other, limit = 11) {
  const m = { s: start('weights'), ids: Object.keys(users) }
  m.s.limit = limit
  m.record = beginRecord(m, users)
  for (const i of [first, 1 - first])
    assert(recordMove(m, i, String(i === seat ? mine : other), 'human'))
  return playerRecord(completeRecord('synthetic', m, users), m.ids[seat])
}

test('The three-way opening comparison in Loadstone follows the player and never reads a sealed response', () => {
  const points = openings.find((o) => o.limit === 11).points
  for (const mine of [1, 6, 7]) {
    const rivals = [1, 6, 7].filter((x) => x !== mine)
    const values = rivals.map((y) => (100 * points[mine - 1][y - 1]).toFixed(1) + '%')
    const notes = new Set()
    for (const seat of [0, 1])
      for (const first of [0, 1])
        for (const other of [1, 3, 6, 7]) {
          const r = review(seat, first, mine, other)
          const event = r.events[0]
          const tip = coach(r, event)
          assert(tip.startsWith('Your ' + mine) && tip.length < 170)
          for (const value of values) assert(tip.includes(value), tip)
          assert.equal(tip, coach(r, { ...event, after: { score: [99, 99] } }))
          assert.equal('', coach(r, { ...event, after: undefined }))
          assert.doesNotMatch(coach({ ...r, partial: true }, event), /%/)
          notes.add(tip)
        }
    assert.equal(notes.size, 1)
    const different = review(0, 1, mine, 3, 10)
    assert.doesNotMatch(coach(different, different.events[0]), /%/)
  }
})
