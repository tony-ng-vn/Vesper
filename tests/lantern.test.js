import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bot, play, start, view } from '../server/games.js'
import { beginRecord, completeRecord, playerRecord, recordMove } from '../server/records.js'
import { lanternPlan } from '../public/lantern.js'
import { coach } from '../public/coach.js'
import { atRoll } from './fixtures.js'

const cells = Array.from({ length: 36 }, (_, k) => k)
const deal = (target) => atRoll((target + 0.5) / 36, () => start('hunt'))

test('Lantern Hunt minimax matches every legal probe on the reachable clue sets', (t) => {
  // Read all distances and winning probes back from the live rules.
  const response = cells.map((k) =>
    cells.map((target) => {
      const s = deal(target)
      assert.ok(play(s, 0, String(k)))
      assert.equal(s.over, target === k)
      if (s.over) {
        assert.equal(s.winner, 0)
        return 0
      }
      const v = view(s, 1)
      assert.equal(v.actions.length, 35)
      assert(!v.actions.some((a) => a.id === String(k)))
      return Number(v.cells[k].text)
    }),
  )

  // Solve independently, with no parity or group-size shortcuts. Two
  // histories retaining the same targets differ only in which constant-
  // distance probes they used. Those probes stay constant after any later
  // refinement. Their count is sufficient to memoize the VALUE, never the
  // legal moves. Keep one real history per class for the move comparison.
  const memo = new Map()
  let moves = 0,
    deliberate = 0
  function solve(group, past, directOnly = false) {
    const key = group.join(',') + '/' + (directOnly ? 'direct' : past.length)
    if (memo.has(key)) return memo.get(key)
    const board = cells.map((k) => (past.includes(k) ? String(response[k][group[0]]) : ''))
    const options = directOnly ? group : cells.filter((k) => board[k] === '')
    const plan = directOnly ? null : lanternPlan(board)
    if (!directOnly) assert.deepEqual(plan.possible, group)
    let best = -1
    for (const k of options) {
      const misses = Map.groupBy(group, (target) => response[k][target])
      let value = misses.has(0) ? 1 : 0
      misses.delete(0)
      for (const next of misses.values()) value += next.length - solve(next, [...past, k], directOnly)
      if (!directOnly) {
        assert.equal(plan.wins[k], value)
        moves++
      }
      best = Math.max(best, value)
    }
    if (!directOnly) {
      assert.equal(plan.best, best)
      const candidates = group.filter((k) => plan.wins[k] === best)
      if (!candidates.length) deliberate++
      assert.deepEqual(
        plan.picks,
        candidates.length ? candidates : options.filter((k) => plan.wins[k] === best),
      )
    }
    memo.set(key, best)
    return best
  }
  assert.equal(solve(cells, []), 18)
  assert.equal(deliberate, 20)
  t.diagnostic(
    memo.size +
      ' clue classes, ' +
      moves +
      ' legal probes, ' +
      deliberate +
      ' classes requiring a miss',
  )
  assert.equal(solve(cells, [], true), 19)
  assert.deepEqual(lanternPlan(cells.map(() => '')).picks, [14, 15, 20, 21])
})

test('After C3 shows 5, missing on purpose beats every immediate guess', () => {
  const users = { left: {}, right: {} }
  const answers = new Set()
  for (const target of [5, 29, 30, 34]) {
    const m = { s: deal(target), ids: Object.keys(users) }
    m.record = beginRecord(m, users)
    assert(recordMove(m, 0, '14', 'human'))
    const plan = lanternPlan(view(m.s, 1).cells.map((c) => c.text))
    assert.deepEqual(plan.possible, [5, 29, 30, 34])
    assert.deepEqual(plan.picks, [0, 7, 21, 28, 35])
    assert.equal(plan.best, 2)
    for (const k of plan.possible) assert.equal(plan.wins[k], 1)
    assert.equal(
      atRoll(0, () => bot(m.s, 1, 'expert')),
      '0',
    )
    assert.equal(
      atRoll(0, () => bot(m.s, 1, 'house')),
      '5',
    )
    assert(recordMove(m, 1, '0', 'human'))
    assert.equal(m.s.over, false)
    const report = playerRecord(completeRecord('synthetic', m, users), 'right')
    const tip = coach(report, report.events[0])
    assert.match(tip, /A1 cannot hold the lantern.*2 of 4.*only 1/)
    answers.add(tip)
  }
  assert.equal(answers.size, 1, 'same advice despite a different hidden target and later clue')
})

test('A public clue can pass the same three-way dilemma back, but only once per square', () => {
  for (const target of [29, 30, 34]) {
    const s = deal(target)
    for (const [j, k] of [2, 8, 14, 20, 26].entries()) {
      assert(play(s, s.turn, String(k)))
      const cells = view(s, s.turn).cells.map((c) => c.text)
      const plan = lanternPlan(cells)
      assert.deepEqual(plan.possible, [29, 30, 34])
      assert.equal(plan.best, j % 2 ? 2 : 1)
      assert.equal(plan.direct, 1)
      const choice = Number(atRoll(0, () => bot(s, s.turn, 'expert')))
      assert.equal(cells[choice], '')
      assert.equal(plan.possible.includes(choice), j % 2 === 0)
    }
  }
})
