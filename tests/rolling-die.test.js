import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start, play, view, bot } from '../server/games.js'
import { cubeDeals } from '../server/cube-deals.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { courseMoves, dieCodes, dieFaces, rollGain, rollPlan } from '../public/rolling.js'
import { practiceRoles } from '../public/practice.js'
import { scoreQuestion } from '../public/ruling.js'
import { coach } from '../public/coach.js'
import { rollComparison } from '../public/rolling-review.js'
import { pathAudit } from '../scripts/rolling-audit.js'
import { outlook } from '../scripts/rolling-die.js'

import { sequence } from '../studio/sequence.js'

const { board } = sequence('cube')[0]
const film = [...board.gold, ...board.dice]
const restore = (x) => JSON.parse(JSON.stringify(x))
function deal([a, b, x, y] = film) {
  assert(cubeDeals.some((m) => m.join() === [a, b, x, y].join()))
  const s = start('cube')
  s.course = { at: [0, 0], gold: [a, b], dice: [x, y] }
  return s
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' vs ' + b)
const answer = (s, i, r = s.ruling) => scoreQuestion(s.id, i, s.over ? s.round : s.round - 1, r, String)

test('All retained courses start level with a genuine choice in either role', () => {
  assert.equal(practiceRoles('cube'), null)
  assert.equal(cubeDeals.length, 101)
  assert.equal(new Set(cubeDeals.map((t) => t.join())).size, 101)
  assert.equal(new Set(cubeDeals.map((t) => t.slice(2).join())).size, 57)
  assert.deepEqual([...new Set(cubeDeals.flatMap((t) => t.slice(2)))].sort(), dieCodes)
  for (const [a, b, x, y] of cubeDeals) {
    const c = { at: [0, 0], dice: [x, y], gold: [a, b] }
    const original = rollPlan(c, 0),
      flip = rollPlan({ ...c, dice: [y, x] }, 0)
    assert(original.mixed && flip.mixed)
    near(original.value, 0)
    near(flip.value, 0)
    near(original.p, flip.q)
    near(original.q, flip.p)
    assert(Math.min(original.p, original.q, 1 - original.p, 1 - original.q) >= 0.15 - 1e-10)
  }
})

test('The film shows a seven-point ambush and a profitable two against a three', () => {
  const s = deal(),
    m = rollPlan(s.course, 0)
  assert.deepEqual(s.course, board)
  assert.deepEqual(m.rows, [1, 5])
  assert.deepEqual(m.cols, [1, 5])
  ;[0, 5 / 6, 1, 1 / 6].forEach((share, k) => near((1 + m.payoffs[k]) / 2, share))
  near(m.p, 0.5)
  near(m.q, 0.4)
  near(outlook(s.course).tie, 1 / 20)
  const study = pathAudit([film])
  assert.equal(study.positions, 8641)
  assert.equal(study.leaves, 4900)
  assert(study.worstError < 1e-10)
  assert.equal(study.openings.greedy.zero, 2)
  assert(play(s, 0, '5') && play(s, 1, '1'))
  assert.deepEqual(s.score, [2, 3])
  assert.equal(rollPlan(s.course, -1).value, 1)
  const r = deal()
  assert(play(r, 0, '1') && play(r, 1, '1'))
  assert.deepEqual(r.score, [0, 7])
  assert.equal(rollPlan(r.course, -7).value, -1)
  assert.match(answer(r, 0), /You rolled 4 and your rival rolled 3/)
  assert.match(answer(r, 1), /You rolled 3 and your rival rolled 4/)
  assert.match(answer(r, 1), /3 \+ 4 = 7 points/)
})

test('The live policies use the caller’s public dice, even before the second seal', (t) => {
  const s = deal()
  const before = structuredClone(view(s, 1))
  assert.deepEqual(before.course.dice, [214, 123])
  assert.equal(s.turn, -1)
  assert(!play(s, 0, '24'))
  assert(play(s, 0, '1'))
  assert(!play(s, 0, '5'))
  assert.deepEqual(view(s, 1), before)
  const saved = restore(s)
  assert.deepEqual(view(saved, 1), before)
  assert.equal(view(saved, 0).sealedLabel, 'Right')
  assert.deepEqual(view(saved, 0).actions, [])
  assert.equal(saved.rev, 0)
  assert.equal(saved.ruling, undefined)
  let draw = 0.39
  t.mock.method(Math, 'random', () => draw)
  assert.equal(bot(saved, 1, 'expert'), '1')
  draw = 0.41
  assert.equal(bot(saved, 1, 'expert'), '5')
  const unsealed = deal()
  draw = 0.45
  assert.equal(bot(unsealed, 0, 'expert'), '1')
  assert.equal(bot(unsealed, 0, 'house'), '5')
  draw = 0.38
  assert.equal(bot(unsealed, 0, 'house'), '1')
  draw = 0.51
  assert.equal(bot(unsealed, 0, 'expert'), '5')
  assert.equal(bot(unsealed, 0, 'relaxed'), '1')
  assert(play(saved, 1, '5'))
  assert.deepEqual(saved.score, [4, 1])
  assert.equal(saved.rev, 1)
  assert.equal(saved.round, 2)
  assert.deepEqual(view(saved, 1).course, { at: [5, 1], dice: [154, 421], gold: [9, 22] })
  assert.match(answer(saved, 1), /You reached A2 for 1/)
})

test('Double squares, equal faces and visibly broken receipts', () => {
  for (const [row, k, gain] of [
    [[1, 9, 263, 541], 1, [20, 0]],
    [[1, 14, 246, 536], 1, [2, 2]],
    [[2, 13, 415, 513], 5, [1, 1]],
  ]) {
    const s = deal(row)
    assert(play(s, 1, String(k)) && play(s, 0, String(k)))
    assert.deepEqual(s.score, gain)
    const fact = answer(s, 0)
    if (gain[0] === 20) assert.match(fact, /\(4 \+ 6\) × 2 = 20 points/)
    else if (gain[0] === 2) assert.match(fact, /Each keeps 1 × 2 points/)
    else assert.match(fact, /Each keeps 1 point\./)
    for (const wrong of [
      { at: [24, 24] },
      { round: 2 },
      { shown: [4, 0] },
      { gain: [0, 0] },
      { gold: [2, 2] },
    ])
      assert.equal(answer(s, 0, { ...s.ruling, ...wrong }), '')
  }
  assert.deepEqual(rollGain([1, 5], [1, 6], [1, 5]), [2, 12])
  assert.deepEqual(rollGain([24, 24], [6, 5], [1, 5]), [0, 11])
})

test('Every orientation rolls physically along all 70 routes and reaches E5', () => {
  function count(k, d, faces) {
    const [up, bottom, north, south, east, west] = faces
    assert.deepEqual(dieFaces(d), [up, north, east])
    if (k === 24) return 1
    let n = 0
    for (const child of courseMoves({ at: [k], dice: [d] })) {
      const next =
        child.at === k + 1
          ? [west, east, north, south, up, bottom]
          : [north, south, bottom, up, east, west]
      n += count(child.at, child.code, next)
    }
    return n
  }
  assert.equal(dieCodes.length, 24)
  for (const d of dieCodes) {
    const [u, n, e] = dieFaces(d)
    assert.equal(count(0, d, [u, 7 - u, n, 7 - n, e, 7 - e]), 70)
  }
  assert.equal(rollPlan({ at: [1, 0], dice: [123, 214], gold: [9, 22] }, 0), undefined)
  assert.equal(rollPlan({ at: [0, 0], dice: [111, 214], gold: [9, 22] }, 0), undefined)
})

test('A complete review can explore the decision without conditioning on its later reveal', () => {
  const users = { a: { training: false }, b: { training: false } }
  const m = { s: deal(), ids: ['a', 'b'], human: true }
  m.record = beginRecord(m, users)
  for (const [x, y] of [
    [1, 1],
    [6, 2],
    [7, 7],
    [8, 8],
    [9, 13],
    [14, 18],
    [19, 19],
    [24, 24],
  ]) {
    const previous = structuredClone(view(m.s, 1))
    assert(recordMove(m, 0, String(x), 'human'))
    assert.deepEqual(view(m.s, 1), previous)
    assert.equal(m.record.events.at(-1).after, undefined)
    assert(recordMove(m, 1, String(y), 'human'))
  }
  assert.equal(m.s.over, true)
  assert.deepEqual(m.s.score, [22, 39])
  assert.equal(m.s.winner, 1)
  const row = completeRecord('demo', m, users)
  for (const seat of [0, 1]) {
    const review = playerRecord(row, m.ids[seat])
    assert.equal(review.events.length, 8)
    assert(review.events.every((e) => e.seat === seat && e.after?.ruling?.round === e.round))
    const e = review.events[0]
    assert.deepEqual(e.before.course.dice, seat ? [214, 123] : [123, 214])
    assert.equal(e.before.sealed, undefined)
    const tip = coach(review, e, 0)
    assert.match(tip, seat ? /Try 40% right and 60% down/ : /Try 50% right and 50% down/)
    const matrix = rollComparison(review, e)
    assert.match(matrix, seat ? /\+7 \/ \+0<br><b>100%/ : /\+0 \/ \+7<br><b>0%/)
    assert.match(matrix, /83.3%/)
    const prefix = { ...review, events: [e] }
    const changed = { ...e, after: { score: [1, 2] } }
    assert.equal(rollComparison(prefix, changed), matrix)
    assert.equal(coach(prefix, changed, 0), tip)
    for (const r of [
      { ...review, partial: true },
      { ...review, reason: 'resigned' },
      { ...review, seat: 1 - seat },
    ])
      assert.equal(rollComparison(r, e), '')
    assert.equal(rollComparison(review, { ...e, before: { ...e.before, course: undefined } }), '')
    assert.equal(rollComparison(review, review.events.at(-1)), '')
    assert.equal(rollComparison(review, { ...e, after: undefined }), '')
  }
})

test('A saved second solo run still plays by the original rule', () => {
  const s = deal()
  delete s.course
  Object.assign(s, { turn: 0, pos: 0, faces: [1, 2, 3] })
  for (const k of [1, 2, 3, 8, 13, 14, 19, 24]) assert(play(s, 0, String(k)))
  assert.deepEqual(s.score, [31, 0])
  const old = restore(s)
  assert.equal(old.turn, 1)
  assert.match(view(old, 1).previousRules, /same course/)
  assert.deepEqual(view(old, 1).faces, [1, 2, 3])
  while (!old.over) assert(play(old, 1, bot(old, 1, 'expert')))
  assert.equal(old.winner, -1)
  assert.deepEqual(old.score, [31, 31])
})
