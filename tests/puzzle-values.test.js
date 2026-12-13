import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bankable, magicStudy } from '../scripts/puzzle-values.js'
import { start, play, view } from '../server/games.js'
import { decide } from '../server/bots.js'
import { seeded, withRandom } from './fixtures.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { solveQuestion } from '../server/bots-puzzles.js'
import { lesson, cellName } from '../public/patterns.js'
import { knightCounts } from '../public/knight.js'
import { coach } from '../public/coach.js'

test('Three to five ordered digit expressions agree with live Golden Mean play', () => {
  for (const seed of [11, 23, 37, 41, 73]) {
    const s = seeded(seed, () => start('formula'))
    assert(play(s, 0, 'pair' + s.offers[0]))
    assert(play(s, 1, 'pair' + s.offers[1]))
    // A terminal comparison preserves both banked totals.
    s.round = 3
    for (let i = 0; i < 2; i++) {
      const [target] = view(s, i).hint.match(/\d+/g).map(Number)
      const hand = view(s, i).strip.map((c) => c.text)
      const { error, digits } = bankable(hand)[target - 11]
      let length = 0
      while (s.turn === i) {
        const action = decide(view(s, i), 'expert')
        if (/^\d$/.test(action)) length++
        assert(play(s, i, action))
        if (s.over) break
      }
      assert.equal(Math.abs(target - s.val[i]), error)
      assert.equal(length, digits)
    }
  }
})

test('Only 16 Order of Nine masks lack a complete line through the gap', () => {
  assert.deepEqual(magicStudy(), { masks: 252, one: 236, two: 16 })
})

function tourLesson(path) {
  const m = { s: start('tour'), ids: ['guest', 'bot0'] }
  const users = { guest: {} }
  m.record = beginRecord(m, users)
  for (const k of path) assert(recordMove(m, 0, String(k), 'human'))
  const r = playerRecord(completeRecord('knight', m, users), 'guest')
  return r.events.map((e) => coach(r, e))
}

test('All 16 losing second jumps force a short chain between both ends', () => {
  const starts = knightCounts(Array(25).fill(''))
  assert.equal(
    starts.reduce((a, b) => a + b),
    1728,
  )
  assert.equal(starts[0], 304)
  assert.equal(starts[12], 64)
  assert.equal(starts[2], 56)
  assert.equal(starts[1], 0)
  assert.match(tourLesson([1])[0], /alternates colours/)
  let traps = 0
  for (const [i, n] of starts.entries()) {
    if (!n) continue
    const board = Array(25).fill('')
    board[i] = '1'
    const reply = knightCounts(board)
    assert.equal(
      reply.reduce((a, b) => a + b),
      n,
    )
    for (const [k, m] of reply.entries())
      if (m === 0) {
        traps++
        assert.match(tourLesson([i, k])[1], /forced .*16 squares outside the path.*kept 28 full tours/)
      }
  }
  assert.equal(traps, 16)
  const report = tourLesson([2, 11, 0])
  assert.match(report[1], /A1–C2–E1–D3–E5–C4–A5.*A2/)
  assert.match(report[2], /No jump could complete a tour/)
  assert.equal(report[1], tourLesson([2, 11])[1])
  assert.equal(knightCounts(['1', '2', ...Array(23).fill('')]), undefined)
})

function magicDeal(rotation, q, a, b) {
  // Invert the live Fisher-Yates shuffle to put the query and the two
  // covered dots at exactly these indices on each of the four squares.
  const indices = Array.from({ length: 9 }, (_, k) => k)
  const chosen = [q, a, b]
  const desired = [...chosen, ...indices.filter((k) => !chosen.includes(k))]
  const rolls = [(rotation + 0.5) / 4]
  for (let i = 8; i > 0; i--) {
    const j = indices.indexOf(desired[i])
    assert(j <= i)
    rolls.push((j + 0.5) / (i + 1))
    ;[indices[i], indices[j]] = [indices[j], indices[i]]
  }
  return withRandom(
    () => rolls.shift() ?? 0,
    () => start('magic'),
  )
}

test('Every mask and orientation receives a numeric explanation only after the reveal', () => {
  let count = 0,
    two = 0
  for (let rotation = 0; rotation < 4; rotation++)
    for (let q = 0; q < 9; q++)
      for (let a = 0; a < 9; a++)
        for (let b = a + 1; b < 9; b++) {
          if (q === a || q === b) continue
          const s = magicDeal(rotation, q, a, b)
          const v = view(s, 0)
          const cells = v.cells.map((c) => c.text)
          assert.deepEqual([cells[q], cells[a], cells[b]], ['?', '·', '·'])
          const event = { before: { cells, hint: v.hint } }
          assert.equal(lesson('magic', event), '')
          assert.equal(String(solveQuestion(v)), s.answer)
          event.after = { answer: s.answer }
          const tip = lesson('magic', event)
          const steps = Array.from(tip.matchAll(/([A-C][1-3]) = 15 − (\d) − (\d) = (\d)\./g))
          assert(steps.length === 1 || steps.length === 2, tip)
          assert.equal(steps.at(-1)[1], cellName(q, 3))
          assert.equal(steps.at(-1)[4], s.answer)
          if (steps.length === 2) {
            assert([cellName(a, 3), cellName(b, 3)].includes(steps[0][1]))
            assert(steps[1].slice(2, 4).includes(steps[0][4]))
            two++
          }
          for (const [, , , , value] of steps) assert(Number(value) >= 1 && Number(value) <= 9)
          for (const [, , left, right, result] of steps) assert.equal(15 - left - right, +result)
          assert.deepEqual(
            cells,
            v.cells.map((c) => c.text),
          )
          count++
        }
  assert.deepEqual([count, two], [1008, 64])
})
