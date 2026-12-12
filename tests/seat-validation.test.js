import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, start, play, view } from '../server/games.js'
import { beginRecord, recordMove } from '../server/records.js'

test('The simultaneous turn marker cannot act as an extra guest', () => {
  const s = start('recall')
  const m = { s, ids: ['left', 'right'] }
  m.record = beginRecord(m, {})
  const id = view(s, 0).actions[0].id
  const before = structuredClone(m)
  for (const i of [-1, '0', 0.5, 2, null, undefined]) {
    assert.equal(active(s, i), false)
    assert.equal(play(s, i, id), false)
    assert.equal(recordMove(m, i, id, 'human'), false)
  }
  assert.deepEqual(m, before)
  assert.ok(recordMove(m, 0, id, 'human'))
  assert.equal(active(s, 0), false)
  assert.equal(active(s, 1), true)
})
