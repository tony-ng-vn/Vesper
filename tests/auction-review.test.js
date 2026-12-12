import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start } from '../server/games.js'
import { beginRecord, completeRecord, playerRecord, recordMove } from '../server/records.js'
import { bidLesson } from '../public/auction-review.js'
import { seeded } from './fixtures.js'

function record(seat, choice) {
  const users = { a: {}, b: {} }
  const m = { ids: ['a', 'b'], s: seeded(18, () => start('bid')) }
  m.s.lots = [2, 3, 5, 4, 1, 6]
  m.record = beginRecord(m, users)
  for (const [mine, other] of [
    [5, 0],
    [5, 0],
    [0, 12],
    [0, 0],
    [4, choice],
    [1, 3],
  ]) {
    assert.ok(recordMove(m, 1 - seat, String(other), 'human'))
    assert.ok(recordMove(m, seat, String(mine), 'human'))
  }
  const row = completeRecord('bid', m, users)
  return playerRecord(row, m.ids[seat])
}

test('a fifth-lot rehearsal compares the cost of buying one point and keeping enough for six', () => {
  for (const seat of [0, 1]) {
    const r = record(seat, 0)
    const clone = structuredClone(r)
    const move = r.events[4]
    const other = record(seat, 3).events[4]
    assert.deepEqual(move.before.score, [5, 5])
    assert.notEqual(move.after.note, other.after.note)
    const lesson = bidLesson(move.before, seat, 4)
    assert.equal(lesson, bidLesson(other.before, seat, 4))
    assert.match(lesson, /balance is 1 against their 3/)
    assert.match(lesson, /outbid you for the last 6 points/)
    assert.match(lesson, /Bid 0 instead to guarantee a win/)
    assert.match(bidLesson(move.before, seat, 1), /guarantees a win/)
    assert.equal(bidLesson(move.before, seat, 6), undefined)
    assert.equal(bidLesson({ ...move.before, strip: [] }, seat, 4), undefined)
    assert.deepEqual(r, clone)
  }
})
test('draws count half unless the seat was playing for a published tiebreak', () => {
  const b = record(0, 1).events[5].before
  const before = { ...b, prompt: 'Your balance 1  ·  Rival 1', score: [5, 5] }
  assert.match(bidLesson(before, 0, 1), /0\.50/)
  assert.match(bidLesson({ ...before, stakes: 1 }, 0, 1), /guarantees at least a draw/)
  assert.match(bidLesson({ ...before, stakes: -1 }, 0, 1), /them force at least a draw/)
})
