import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bot, play, start } from '../server/games.js'
import { atRoll, seeded } from './fixtures.js'

function reveal(s, a, b) {
  assert.ok(play(s, 0, String(a)))
  assert.ok(play(s, 1, String(b)))
}
test('an exchanged bid report can distinguish two safe prices but cannot spend a forced win', () => {
  const s = seeded(985, () => start('bid', ['Noor', 'Ava']))
  s.lots = [1, 2, 3, 4, 5, 6]
  s.skill = 'expert'
  reveal(s, 6, 0)
  reveal(s, 7, 0)
  reveal(s, 0, 14)
  assert.deepEqual(s.score, [3, 3])
  assert.deepEqual(s.money, [2, 1])
  const response = (predicted) => {
    const copy = structuredClone(s)
    copy.prepared = [{ game: 'bid', name: 'Noor', facts: [0, 0, 14, predicted] }, null]
    return atRoll(0, () => bot(copy, 0))
  }
  assert.equal(response(0), '1')
  // Even an accurate prediction of one is a trap. Taking four for
  // two leaves the rival the only coin, enough to take the final six.
  const trap = structuredClone(s)
  reveal(trap, 2, 1)
  reveal(trap, 0, 0)
  reveal(trap, 0, 1)
  assert.equal(trap.winner, 1)
  assert.notEqual(response(1), '2')
  reveal(s, Number(response(1)), 1)
  reveal(s, 1, 0)
  reveal(s, 1, 0)
  assert.equal(s.winner, 0)
})
