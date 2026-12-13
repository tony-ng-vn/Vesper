import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, bot, play, start, view } from '../server/games.js'
import { beginRecord, completeRecord, decisions, playerRecord, recordMove } from '../server/records.js'
import { coach } from '../public/coach.js'

const users = { north: { training: true }, south: { training: true } }
function match(id, prefix, original = false) {
  const m = { s: start(id), ids: Object.keys(users), human: true }
  if (original) delete m.s.earlyDraw
  m.record = beginRecord(m, users)
  for (const k of prefix) place(m, k)
  return m
}
function place(m, k) {
  assert(recordMove(m, m.s.turn, String(k), 'human'))
}
function record(m) {
  return completeRecord('trial', m, users)
}
function checkDraw(m) {
  const { s } = m
  assert.equal(s.winner, -1)
  assert.match(s.summary, /Neither side can make five/)
  assert.equal(s.round, m.record.events.length)
  for (const seat of [0, 1]) {
    assert(!active(s, seat))
    assert.equal(view(s, seat).hint, s.summary)
    assert.deepEqual(view(s, seat).actions, [])
    assert.equal(bot(s, seat), undefined)
    assert(!play(s, seat, String(s.b.indexOf(-1))))
  }
  const training = [...decisions(record(m))]
  assert.equal(training.length, s.round)
  for (const move of training) assert.equal(move.result, 'draw')
}

test('Gomoku stops when the last span closes, even with different longest runs and 33 open squares', () => {
  const prefix = [
    59, 49, 60, 61, 37, 48, 50, 70, 58, 57, 47, 71, 69, 36, 91, 80, 73, 51, 41, 40, 29, 17, 79, 89, 103,
    67, 83, 93, 100, 104, 82, 56, 92, 45, 78, 23, 34, 26, 46, 24, 25, 12, 0, 72, 84, 85, 95, 106, 63,
    53, 52, 30, 102, 101, 114, 66, 107, 15, 16, 3, 39, 11, 14, 42, 64, 54, 6, 9, 20, 55, 44, 77, 99, 76,
    65, 86, 116, 115, 4, 8, 38, 98, 120, 119, 108, 10, 43,
  ]
  const m = match('five', prefix)
  m.s = JSON.parse(JSON.stringify(m.s))
  assert.equal(view(m.s, 1).previousRules, undefined)
  place(m, 112)
  assert.equal(m.s.b.filter((v) => v === -1).length, 33)
  assert.deepEqual(m.s.score, [3, 4])
  checkDraw(m)
  const r = playerRecord(record(m), 'south')
  assert.match(coach(r, r.events.at(-1)), /C11 blocked A11–E11.*draw/)
  const old = match('five', prefix, true)
  place(old, 112)
  assert.match(view(old.s, 0).previousRules, /full board/)
  assert.equal(view(old.s, 0).actions.length, 33)
})

// House trial 33 at seed 241214. H8 and H9 are the last two gaps in
// H5–H9. The other open squares, A7 and A1, can still absorb both replies.
const veiled = [
  40, 49, 41, 39, 59, 50, 48, 32, 42, 43, 51, 31, 33, 60, 15, 24, 29, 47, 55, 58, 37, 46, 13, 21, 14,
  12, 16, 17, 22, 38, 56, 44, 35, 36, 28, 1, 45, 4, 3, 67, 68, 80, 71, 76, 77, 64, 65, 27, 18, 74, 72,
  5, 8, 30, 34, 20, 66, 23, 57, 53, 11, 61, 19, 2, 62, 52, 78, 25, 10, 6, 26, 69, 63, 75, 7, 73, 9,
]

test('Veiled Five waits for the final chance, reveals no early owners and reviews only remembered placements', () => {
  const m = match('blind', veiled)
  for (const i of [0, 1]) {
    const v = view(m.s, i)
    assert(!v.over)
    assert.equal(v.summary, undefined)
    assert(v.cells.every((c) => !c.text || /^[◆✦✤✧]$/.test(c.text)))
    assert(!v.b && !v.stack && !v.recalled)
  }
  // Even a line that requires cooperation is still a possible win.
  const live = structuredClone(m.s)
  for (const k of [70, 0, 79]) assert(play(live, live.turn, String(k)))
  assert.equal(live.winner, 1)
  assert.equal(live.score[1], 5)
  place(m, 54)
  checkDraw(m)
  const r = playerRecord(record(m), 'south')
  const last = r.events.at(-1)
  assert(last.before.cells.every((c) => !c || /^[◆✦✤✧]$/.test(c)))
  assert.match(coach(r, last), /A7.*too few turns.*H5–H9.*draw/)
  assert.equal(coach({ ...r, partial: true }, last), '')
  r.events[0].id = r.events[1].id
  assert.equal(coach(r, last), '')
})

test('Earlier saves finish the board without promising either player a nonexistent turn', () => {
  const old = match('blind', veiled, true)
  old.s = JSON.parse(JSON.stringify(old.s))
  place(old, 54)
  for (const k of [0, 79, 70]) place(old, k)
  assert.equal(old.s.winner, -1)
  for (const name of old.ids) {
    const r = playerRecord(record(old), name)
    assert.equal(coach(r, r.events.at(-1)), '')
  }
  assert.match(view(old.s, 0).previousRules, /full board/)
})

test('A lone diagonal keeps play alive in both directions', () => {
  // White already has D6 and E5. Let them fill C7, B8 and A9, or
  // block C7 immediately. Reflect the game to test the other diagonal.
  const before = [
    40, 49, 41, 39, 59, 50, 48, 32, 42, 43, 51, 31, 33, 60, 15, 24, 29, 47, 55, 58, 37, 46, 13, 21, 14,
    12, 16, 17, 22, 38, 65, 44, 35, 66, 36, 27, 76, 75, 1, 4, 5, 80, 71, 69, 67, 45, 52, 30, 57, 28, 23,
    34, 20, 61, 74, 19, 3,
  ]
  for (const map of [(k) => k, (k) => k + 8 - 2 * (k % 9)]) {
    const m = match('blind', before.map(map))
    const live = structuredClone(m.s)
    for (const k of [53, 56, 68, 64, 11, 72]) assert(play(live, live.turn, String(map(k))))
    assert.equal(live.winner, 0)
    place(m, map(56))
    checkDraw(m)
  }
})
