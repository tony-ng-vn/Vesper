import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, view } from '../server/games.js'
import { prepareTable } from '../server/accords.js'
import { beginRecord, recordMove } from '../server/records.js'

test('The higher qualifier gets the draw in Gold Standard cuts, never at a practice table', () => {
  const members = [{ id: 'high' }, { id: 'low' }]
  const m = { ids: ['high', 'low'], s: start('bound') }
  assert.equal(view(m.s, 0).stakes, undefined)
  prepareTable({ phase: 'duel', members, draw: {} }, m)
  m.s = JSON.parse(JSON.stringify(m.s))
  m.record = beginRecord(m, {})
  for (const i of [0, 1]) {
    assert.match(view(m.s, i).prompt, i ? /Must win/ : /Draw advances you/)
    assert.ok(recordMove(m, i, '0', 'human'))
    assert.equal(m.record.events.at(-1).before.stakes, i ? -1 : 1)
  }
  for (let n = 1; n < 6; n++) for (const i of [0, 1]) assert.ok(recordMove(m, i, '0', 'human'))
  assert.equal(m.s.winner, -1)
})
