import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start, play, view, bot } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { fenceMoves } from '../public/fence.js'
import { coach } from '../public/coach.js'

// In this legal position the only immediately scoring edge loses.
const opening = [3, 7, 11, 13, 21, 23, 27, 31, 33, 35, 37, 39, 41, 43, 45, 47]
test('The Last Fence verifies every continuation of a handout through real moves', () => {
  const s = start('fence')
  for (const k of opening) assert(play(s, s.turn, String(k)))
  assert.deepEqual(s.score, [2, 0])
  assert.equal(s.turn, 0)
  const seen = new Map()
  function search(s) {
    if (s.over) return 0
    const ids = view(s, s.turn).actions.map((a) => +a.id)
    const key = ids.join()
    if (seen.has(key)) return seen.get(key)
    const plan = fenceMoves(ids)
    let best = -10
    for (const k of ids) {
      const next = structuredClone(s)
      assert(play(next, s.turn, String(k)))
      const gain = next.score[s.turn] - s.score[s.turn]
      const delta = search(next)
      const net = gain + (s.turn === next.turn ? delta : 0 - delta)
      const move = plan.find((a) => a.id === k)
      assert.equal(move.gain, gain)
      assert.equal(move.net, net)
      best = Math.max(net, best)
    }
    seen.set(key, best)
    return best
  }
  assert.equal(search(s), 3)
  assert.equal(seen.size, 255)
  for (const level of ['house', 'expert']) assert.equal(bot(s, 0, level), '15')
  const full = view(start('fence'), 0).actions.map((a) => +a.id)
  assert(fenceMoves(full).every((a) => a.net === undefined))
  assert.deepEqual(fenceMoves([1, 1, 3]), [])
  assert.deepEqual(fenceMoves([1, 2, 3]), [])
})

test('Review can explain the lost point and the 7–2 win before the reply', () => {
  const users = { left: {}, right: {} }
  function review(choice) {
    const m = { s: start('fence'), ids: Object.keys(users) }
    m.record = beginRecord(m, users)
    for (const k of [...opening, choice]) assert(recordMove(m, m.s.turn, String(k), 'human'))
    const r = playerRecord(completeRecord('example', m, users), 'left')
    return coach(r, r.events.at(-1))
  }
  assert.match(review(29), /B5 closes 1 square.*4–5.*B3.*7–2/)
  assert.match(review(15), /B5 closes 1 square.*4–5.*B3.*7–2/)
})
