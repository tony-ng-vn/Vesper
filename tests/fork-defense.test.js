import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bot, play, start, view } from '../server/games.js'
import { beginRecord, completeRecord, playerRecord, recordMove } from '../server/records.js'
import { coach } from '../public/coach.js'
import { seeded } from './fixtures.js'

function position(game, moves) {
  const m = { s: start(game), ids: ['guest', 'rival'] }
  m.record = beginRecord(m, users)
  for (const k of moves) assert(recordMove(m, m.s.turn, String(k), 'human'))
  return m
}
const users = { guest: {} }
const record = (m) => playerRecord(completeRecord('trial', m, users), 'guest')
const tip = (r) => coach(r, r.events.at(-1))
function apply(s, k) {
  const next = structuredClone(s)
  assert(play(next, next.turn, String(k)))
  return next
}
test('A Gomoku counterthreat survives when a direct block loses to a second fork', () => {
  const m = position(
    'five',
    [50, 49, 61, 39, 59, 60, 71, 83, 81, 51, 91, 101, 70, 48, 103, 92, 72, 73, 69, 68, 80, 58, 38, 63],
  )
  for (const skill of ['house', 'expert']) {
    const best = seeded(3220813854, () => bot(m.s, 0, skill))
    assert(['102', '113'].includes(best))
  }
  // D10 forces D11. Every other legal reply allows an immediate five.
  const safe = apply(m.s, 102)
  for (const { id } of view(safe, 1).actions) {
    const reply = apply(safe, id)
    assert(!reply.over)
    if (id !== '113') assert.equal(apply(reply, 113).winner, 0)
  }
  assert(recordMove(m, 0, '27', 'human'))
  assert.match(tip(record(m)), /J5.*K4 and F9.*D10.*D11/)
  // J5 then wins against all 95 replies, verified by the actual rules.
  const fork = apply(m.s, 53)
  const replies = view(fork, 0).actions
  assert.equal(replies.length, 95)
  for (const { id } of replies) assert.equal(apply(apply(fork, id), id === '43' ? 93 : 43).winner, 1)
})

test('Veiled Five shows a denied fork only with a complete private placement history', () => {
  const m = position('blind', [80, 1, 59, 2, 34, 3, 4])
  const r = record(m)
  assert.match(tip(r), /stopped a double threat.*E1.*A1 and F1/)
  assert.equal(tip({ ...r, partial: true }), '')
  r.events.shift()
  assert.equal(tip(r), '')
})
