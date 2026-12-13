import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { start, play } from '../server/games.js'
import { openTwelve, resolveTwelve, twelveStage } from '../server/twelve.js'
import { loadstone } from '../server/loadstone.js'
import { valueAt } from '../server/loadstone-book.js'
import { scenarios, stakes, higherWins } from '../scripts/loadstone-series.js'

const close = (a, b) => assert(Math.abs(a - b) < 1e-8, a + ' vs ' + b)
const signs = [-1, 0, 1]

test('A tied final belongs to its higher qualifier even after the seats reverse', () => {
  for (const first of signs)
    for (const second of signs)
      for (const third of signs) {
        const t = openTwelve(
          [],
          Array.from({ length: 12 }, (_, i) => 'Player ' + i),
          3,
        )
        const seeds = [8, 2]
        for (const member of t.members) member.alive = seeds.includes(member.seed)
        const ids = seeds.map((n) => t.members[n - 1].id)
        t.phase = 'final'
        Object.assign(t.draw, {
          stage: 'final',
          leg: 1,
          pairs: [seeds],
          final: seeds.map((seed) => ({ seed, points: 0 })),
        })
        const results = [first, second, third]
        for (const [i, result] of results.entries()) {
          const stage = twelveStage(t)
          if (!stage) break
          assert.equal(stage.game, ['weights', 'bingo', 'gems'][i])
          const [order] = stage.pairs
          assert.deepEqual(order, i === 1 ? ids.slice().reverse() : ids)
          const winner = result ? order.indexOf(ids[result > 0 ? 0 : 1]) : -1
          resolveTwelve(t, [{ ids: order, winner, score: order.map((_, j) => Number(j === winner)) }])
        }
        assert.equal(t.winner, ids[first + second + third >= 0 ? 0 : 1])
        assert.equal(higherWins(results), t.winner === ids[0])
      }
})

test('A 6 can protect the series lead even while trailing at the Loadstone table', () => {
  const s = start('weights')
  for (const [t, x, y] of [
    [6, 1, 1],
    [6, 2, 2],
    [6, 3, 3],
    [11, 4, 6],
    [6, 5, 7],
  ]) {
    s.limit = t
    assert(play(s, 0, String(x)) && play(s, 1, String(y)))
  }
  s.limit = 11
  assert.deepEqual(s.score, [5, 6])
  assert.deepEqual(s.hands, [
    [6, 7],
    [4, 5],
  ])
  const outcomes = s.hands[0].map((x, i) =>
    s.hands[1].map((y, j) => {
      const counts = [0, 0, 0]
      for (let t = 6; t <= 11; t++) {
        const next = structuredClone(s)
        assert(play(next, 0, String(x)) && play(next, 1, String(y)))
        next.limit = t
        assert(play(next, 1, String(s.hands[1][1 - j])) && play(next, 0, String(s.hands[0][1 - i])))
        assert(next.over)
        counts[next.winner < 0 ? 1 : next.winner === 0 ? 2 : 0]++
      }
      return counts
    }),
  )
  assert.deepEqual(outcomes, [
    [
      [0, 6, 0],
      [0, 0, 6],
    ],
    [
      [0, 0, 6],
      [4, 2, 0],
    ],
  ])
  const usual = loadstone(...s.hands, -1, 11, valueAt)
  close(usual[0], 5 / 8)
  const saved = JSON.parse(
    readFileSync(new URL('../docs/checks/loadstone-series.json', import.meta.url)),
  )
  for (const [i, scenario] of scenarios.entries()) {
    const { lose, draw, win, price } = stakes(scenario)
    const row = saved[i]
    assert.equal(row.cost.name, scenario.name)
    assert.equal(row.states, 411822)
    assert(row.worstGap < 1e-8)
    assert(row.titleIfHighOrdinary <= row.title + 1e-8 && row.title <= row.titleIfLowOrdinary + 1e-8)
    assert.equal(row.opening.length, 6)
    const p = (3 - price) / (6 - 4 * price)
    close(p, [1, 2 / 3, 1 / 2][i])
    close(row.example.higher[0], p)
    const matrix = outcomes.map((r) => r.map(([l, d, w]) => (l * lose + d * draw + w * win) / 6))
    for (let j = 0; j < 2; j++) {
      close(p * matrix[0][j] + (1 - p) * matrix[1][j], row.example.title)
      close(p * matrix[j][0] + (1 - p) * matrix[j][1], row.example.title)
    }
    close(
      row.example.titleIfHighOrdinary,
      Math.min(...[0, 1].map((j) => usual[0] * matrix[0][j] + usual[1] * matrix[1][j])),
    )
    close(row.example.title, [3 / 4, 20 / 27, 1 / 2][i])
  }
  close(saved[0].example.titleIfHighOrdinary, 5 / 8)
})

test('Needing a win mirrors the opposing seat’s need to avoid a loss', () => {
  const [protect, , chase] = JSON.parse(
    readFileSync(new URL('../docs/checks/loadstone-series.json', import.meta.url)),
  )
  // Under the decisive assumption, avoiding a loss is worth three
  // quarters of a title, losing is worth one quarter.
  const mirror = (left, right) => {
    close(2 * (left.title - 1 / 4) + right.title, 1)
    close(2 * (left.titleIfHighOrdinary - 1 / 4) + right.titleIfLowOrdinary, 1)
    close(2 * (left.titleIfLowOrdinary - 1 / 4) + right.titleIfHighOrdinary, 1)
  }
  mirror(protect, chase)
  for (const [i, entry] of protect.opening.entries()) {
    const opposite = chase.opening[i]
    mirror(entry, opposite)
    assert.equal(entry.limit, opposite.limit)
    assert.deepEqual(entry.higher, opposite.lower)
    assert.deepEqual(entry.lower, opposite.higher)
  }
})
