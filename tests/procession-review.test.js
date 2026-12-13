import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'

const users = { left: {}, right: {} }
function review(seat, first, mine, other) {
  const m = { s: start('stairs'), ids: Object.keys(users) }
  m.record = beginRecord(m, users)
  for (const [x, y] of [
    ['6', '8'],
    ['7', '7'],
    ['8', '6'],
    [mine, other],
  ])
    for (const i of [first, 1 - first]) assert(recordMove(m, i, i === seat ? x : y, 'human'))
  return playerRecord(completeRecord('synthetic', m, users), m.ids[seat])
}
test('The Procession review compares two possible responses before the fourth reveal, in either seat', () => {
  for (const [mine, expected] of [
    ['2', ['85.4%', '45.8%']],
    ['4', ['75%', '14.6%']],
  ]) {
    const notes = new Set()
    for (const seat of [0, 1])
      for (const first of [0, 1])
        for (const other of ['1', '2', '3', '4', '5']) {
          const r = review(seat, first, mine, other),
            e = r.events[3]
          const text = coach(r, e)
          notes.add(text)
          assert(text.startsWith('Your ' + mine) && text.length <= 170, text)
          for (const x of expected) assert(text.includes(x))
          assert.equal(text, coach(r, { ...e, after: { score: [51, 1] } }))
          assert.equal('', coach(r, { ...e, after: undefined }))
          assert.doesNotMatch(coach({ ...r, partial: true }, e), /%/)
          assert.doesNotMatch(coach(r, { ...e, before: { ...e.before, score: [2, 3] } }), /%/)
        }
    assert.equal(notes.size, 1)
  }
})
