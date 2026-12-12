import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareTable } from '../server/accords.js'
import { start, view } from '../server/games.js'
import { beginRecord, recordMove } from '../server/records.js'
import { seeded } from './fixtures.js'

function drawAt(t, ids, benefit) {
  const m = { ids, season: 1, s: seeded(882, () => start('bid')) }
  prepareTable(t, m)
  m.s = JSON.parse(JSON.stringify(m.s))
  m.record = beginRecord(m, {})
  for (const i of [0, 1]) {
    const stakes = benefit ? (benefit === ids[i] ? 1 : -1) : undefined
    const v = view(m.s, i)
    assert.equal(v.stakes, stakes)
    if (stakes) assert.match(v.hint, stakes === 1 ? /Draw advances you/ : /Must win/)
    else assert.doesNotMatch(v.hint, /Draw|Must win/)
    assert.ok(recordMove(m, i, '0', 'human'))
    assert.equal(m.record.events.at(-1).before.stakes, stakes)
  }
  for (let k = 1; k < 6; k++) for (const i of [0, 1]) assert.ok(recordMove(m, i, '0', 'human'))
  assert.equal(m.s.winner, -1)
}

test('the public cut rule changes only the value of a draw, never the table result', () => {
  const members = [{ id: 'a' }, { id: 'b' }]
  drawAt({ phase: 'main', members, draw: {} }, ['b', 'a'])
  drawAt({ phase: 'duel', members, draw: {} }, ['b', 'a'], 'b')
  const s = start('bid')
  s.skill = 'expert'
  assert.equal(view(s, 0).stakes, undefined) // pre-existing save
})

test('auction stakes follow qualification and series points, even as seats alternate', () => {
  const members = [{ id: 'a' }, { id: 'b' }]
  // The higher qualifier is seed 2 here. If ahead after the first
  // table, a drawn second table seals the title on a possible 3-3.
  for (const [leg, high, low, winner] of [
    [1, 0, 0],
    [2, 0, 2],
    [2, 1, 1],
    [2, 2, 0, 'b'],
    [3, 1, 3, 'a'],
    [3, 2, 2, 'b'],
  ]) {
    const draw = {
      leg,
      final: [
        { seed: 2, points: high },
        { seed: 1, points: low },
      ],
    }
    drawAt({ phase: 'final', members, draw }, leg === 2 ? ['a', 'b'] : ['b', 'a'], winner)
  }
})
