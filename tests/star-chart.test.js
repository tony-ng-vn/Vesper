import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, view } from '../server/games.js'
import { beginRecord, recordMove } from '../server/records.js'

test('Star Chart restores the score and step count on each legal Undo, including at the start square', () => {
  const m = { s: start('route', ['Visitor']), ids: ['guest'] }
  m.s.b.fill(1)
  m.record = beginRecord(m, { guest: {} })
  for (const move of ['1', '0', '1', 'undo', 'undo', 'undo']) {
    assert(recordMove(m, 0, move, 'human'))
    const used = m.s.trace.length - 1
    assert.equal(view(m.s, 0).score[0], used)
    assert(view(m.s, 0).hint.endsWith(12 - used + ' steps left'))
    assert.equal(m.record.events.at(-1).after.score[0], used)
  }
  assert.equal(recordMove(m, 0, 'undo', 'human'), false)
  assert.deepEqual(
    m.record.events.map((e) => e.after.score[0]),
    [1, 2, 3, 2, 1, 0],
  )
  for (const move of [1, 2, 3, 4, 5, 11, 17, 23, 29, 35])
    assert(recordMove(m, 0, String(move), 'human'))
  assert(m.s.over)
  assert.equal(m.s.winner, 0)
  assert.equal(m.s.score[0], 10)
})
