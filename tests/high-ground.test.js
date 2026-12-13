import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, view, bot, play } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'
import { stackOptions } from '../public/high-ground.js'
import { proof } from '../scripts/stack-opening.js'
import { seeded } from './fixtures.js'

const lesson = [0, 0, 1, 1, 0, 2, 1, 24]
function position(path, guard = true) {
  const s = seeded(25359, () => start('stack'))
  if (!guard) delete s.stackGuard
  for (const k of path) assert(play(s, s.turn, String(k)))
  return s
}
const keys = (s) => view(s, s.turn).actions.map((a) => +a.id)
function choices(s) {
  const v = view(s, s.turn)
  return stackOptions(
    v.cells.map((c) => c.text),
    s.turn,
    keys(s),
    v.stackGuard,
  )
}
function step(s, k) {
  const next = structuredClone(s)
  assert(play(next, next.turn, String(k)))
  return next
}

test('Every opening in the old game has a prescribed win within thirteen plies', () => {
  assert.deepEqual(proof(), {
    openings: 25,
    winByPly: { 7: 264000, 9: 1584000, 11: 3960000, 13: 3960000 },
    games: 9768000,
  })
  const s = position([0, 0, 0, 5, 1, 1, 1, 6, 2, 2, 2, 7, 3], false)
  assert.equal(s.winner, 0)
  assert.equal(s.round, 13)
  assert.match(view(s, 1).previousRules, /up to a height of three/)
})

test('A second layer is protected for exactly one reply, including across a save', () => {
  let s = position([0, 0])
  const v = view(s, 0)
  assert.equal(v.stackGuard, 2)
  assert.match(v.hint, /A1 protected/)
  assert.equal(v.cells[0].text, '●2')
  assert(!keys(s).includes(0))
  assert(!play(s, 0, '0'))
  s = JSON.parse(JSON.stringify(s))
  assert.deepEqual(view(s, 0).actions, v.actions)
  assert(play(s, 0, '1'))
  assert.doesNotMatch(view(s, 1).hint, /protected/)
  assert(play(s, 1, '1'))
  assert(keys(s).includes(0))
  assert(!keys(s).includes(1))
  assert(play(s, 0, '0'))
  assert.match(s.log[0], /locked A1/)
  assert(!keys(s).includes(0))
  const old = position([0, 0], false)
  assert(keys(old).includes(0))
  assert.doesNotMatch(view(old, 0).hint, /protected/)
})

test('On the lesson board C1 alone forces the next win and D1 works after all 21 replies', () => {
  const s = position(lesson)
  assert.deepEqual(
    choices(s).filter((m) => m.forced),
    [{ k: 2, forced: 21 }],
  )
  assert(!choices(position(lesson, false)).some((m) => m.forced))
  for (const skill of ['house', 'expert']) assert.equal(bot(s, 0, skill), '2')
  const next = step(s, 2)
  assert.match(view(next, 1).hint, /C1 protected/)
  assert.equal(keys(next).length, 21)
  for (const k of keys(next)) {
    const after = step(next, k)
    assert.equal(after.over, false)
    assert.equal(bot(after, 0, 'expert'), '3')
    assert.equal(step(after, 3).winner, 0)
  }
})

test('A fresh stone can be covered immediately. The only defence covers the exposed top', () => {
  const s = position([0, 0, 1, 1, 0, 24, 1, 23, 2])
  const plans = choices(s)
  assert.equal(plans.find((m) => m.k === 3).loss, 3)
  assert.deepEqual(
    plans.filter((m) => m.loss == null),
    [{ k: 2 }],
  )
  for (const skill of ['house', 'expert']) assert.equal(bot(s, s.turn, skill), '2')
})

test('The private lesson names a protected cover from the recorded board alone', () => {
  const users = { white: {}, black: {} }
  const m = { s: position([]), ids: Object.keys(users) }
  m.record = beginRecord(m, users)
  for (const k of [...lesson, 2, 3, 3]) assert(recordMove(m, m.s.turn, String(k), 'human'))
  const row = completeRecord('guard', m, users)
  const r = playerRecord(row, 'white'),
    e = r.events.at(-2)
  assert.equal(e.before.stackGuard, 2)
  assert.equal(e.before.cells[2], '●1')
  const text = coach(r, e)
  assert.match(text, /Covering C1 protects it for one reply.*21 replies/)
  assert.equal(coach({ ...r, events: r.events.slice(0, -1) }, e), text)
  const b = playerRecord(row, 'black')
  assert.match(coach(b, b.events.at(-1)), /covering D1.*Every legal move/)
})

test('Current and historic tactical certificates agree with the dealer on every candidate', () => {
  // For each successor try every reply. Where the solver promises
  // a win next turn, require a legal finish after every one.
  const positions = [lesson, [1, 0, 7, 1, 8, 2], [12, 6, 11, 13, 8, 7], [0, 0, 1, 1, 0, 2, 1, 24, 2, 3]]
  for (const guard of [false, true])
    for (const path of positions) {
      const s = position(path, guard)
      for (const m of choices(s)) {
        const q = step(s, m.k)
        assert.equal(!!m.win, q.winner === s.turn)
        if (q.over) continue
        const replies = keys(q)
        let loses = false,
          forced = true
        for (const j of replies) {
          const r = step(q, j)
          if (r.winner === q.turn) loses = true
          if (j === m.loss) assert.equal(r.winner, q.turn)
          if (r.over || (forced && !keys(r).some((x) => step(r, x).winner === s.turn))) forced = false
        }
        assert.equal(loses, m.loss != null)
        assert.equal(forced, !!m.forced)
        if (m.forced) assert.equal(m.forced, replies.length)
      }
    }
})
