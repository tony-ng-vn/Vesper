import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'

function advice(round, score, number, claim, answer, seat) {
  const s = start('claim')
  s.round = round
  s.turn = (round - 1) % 2
  s.h[s.turn] = [number]
  s.score = score
  const ids = ['a', 'b'],
    users = { a: {}, b: {} }
  const m = { s, ids }
  m.record = beginRecord(m, users)
  for (const choice of [String(claim), answer]) assert(recordMove(m, s.turn, choice, 'human'))
  const r = playerRecord(completeRecord('witness', m, users), ids[seat])
  return coach(r, r.events[0])
}

test('The six-round review explains a mixed opening without using a future answer', () => {
  const opener = (answer) => advice(1, [0, 0], 2, 4, answer, 0)
  assert.equal(opener('trust'), opener('check'))
  assert.match(opener('trust'), /3, 4, 5, 6 or 7.*4 about 33%/)
})

test('Final witness advice uses the decision-time margin, never the hidden number', () => {
  for (const [lead, outcome] of [
    [5, /guaranteed a win/],
    [4, /guaranteed a draw/],
    [2, /only way to win/],
  ]) {
    const reply = (n) => advice(6, [12 + lead, 12], n, 4, 'check', 0)
    assert.equal(reply(1), reply(4))
    assert.match(reply(1), outcome)
  }
  assert.match(advice(6, [12, 10], 3, 5, 'check', 1), /Claiming your 3 would have won/)
})
