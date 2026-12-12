import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'

test('A repeated face can teach a bluff without judging it from the later reveal', () => {
  function hint(own, rival, first) {
    const users = { a: {}, b: {} }
    const m = { s: start('doubt'), ids: Object.keys(users) }
    m.s.h = [own, rival]
    m.record = beginRecord(m, users)
    for (const action of [first, '18', 'check']) assert(recordMove(m, m.s.turn, action, 'human'))
    const r = playerRecord(completeRecord('doubt', m, users), 'a')
    return coach(r, r.events.at(-1))
  }
  const before = hint([1, 2, 3], [1, 6, 6], '6')
  assert.match(before, /named 6 without holding it.*all three of their dice/)
  assert.equal(hint([1, 2, 3], [6, 6, 6], '6'), before)
  assert.doesNotMatch(hint([1, 2, 6], [1, 6, 6], '6'), /without holding/)
  assert.doesNotMatch(hint([1, 2, 3], [1, 6, 6], '3'), /without holding/)
})
