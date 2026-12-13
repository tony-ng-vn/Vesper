import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { start, play, bot } from '../server/games.js'
import { procession } from '../server/procession.js'
import { rankPayoffs } from '../server/bots-duels.js'
import { mixture } from '../server/bots-mix.js'
import { atRoll } from './fixtures.js'

function script(a, b, seat = 0) {
  const s = start('stairs')
  for (let k = 0; k < a.length; k++) {
    assert(play(s, seat, a[k]))
    assert(play(s, 1 - seat, b[k]))
  }
  return s
}
const close = (x, y) => assert(Math.abs(x - y) < 1e-8, x + ' vs ' + y)
const ours = [6, 7, 8],
  theirs = [8, 7, 6],
  hand = [1, 2, 3, 4, 5]

test('After 678 meets 876, a falling streak can be bait. A 2 takes three points from the surprise 3', () => {
  const earlier = mixture(rankPayoffs(hand, hand, 0, 0, true, true, theirs)).policy
  assert(earlier[3] > 0.99998)
  const p = procession(hand, hand, 0, ours, theirs)
  close(p[1], 0.359662106)
  close(p[3], 1 - p[1])
  for (const seat of [0, 1]) {
    const s = script('678', '876', seat)
    assert.deepEqual(s.score, [2, 2])
    for (const [roll, expected] of [
      [0.35, '2'],
      [0.36, '4'],
    ]) {
      assert.equal(
        atRoll(roll, () => bot(s, seat, 'expert')),
        expected,
      )
      for (const card of hand) {
        const locked = structuredClone(s)
        assert(play(locked, 1 - seat, String(card)))
        assert.equal(
          atRoll(roll, () => bot(locked, seat, 'expert')),
          expected,
        )
      }
    }
    const bait = '87635214'
    const left = script('67841523', bait, seat)
    const right = script('67821543', bait, seat)
    assert.equal(left.winner, 1 - seat)
    assert.equal(right.winner, seat)
    assert.deepEqual([left.score[seat], left.score[1 - seat]], [7, 10])
    assert.deepEqual([right.score[seat], right.score[1 - seat]], [12, 4])
  }
})

test('The four comparisons at a tied five-card hand follow the 24 possible pairings in each case', () => {
  const expected = [
    [41, 22],
    [7, 36],
  ]
  for (const [row, x] of ['2', '4'].entries())
    for (const [col, y] of ['3', '5'].entries()) {
      let total = 0,
        count = 0
      function visit(mine, other) {
        if (!other.length) {
          const s = script('678' + x + hand.filter((k) => k !== Number(x)).join(''), '876' + y + mine)
          total += s.winner === 0 ? 2 : s.winner === 1 ? 0 : 1
          count++
        }
        for (const rank of other)
          visit(
            mine + rank,
            other.filter((k) => k !== rank),
          )
      }
      visit(
        '',
        hand.filter((k) => k !== Number(y)),
      )
      assert.equal(count, 24)
      assert.equal(total, expected[row][col])
    }
})

test('Independent replay against the sharpest earlier fixed order agrees with the all-order calculation', () => {
  const report = JSON.parse(readFileSync(new URL('../docs/checks/procession.json', import.meta.url)))
  const order = '87635214'
  for (const label of ['earlier', 'current']) {
    const cache = new Map()
    function equity(s, spent) {
      if (s.over) return s.winner === 0 ? 1 : s.winner === 1 ? 0 : 0.5
      const [h, g] = s.hands
      const lead = s.score[0] - s.score[1]
      const key = h.join('') + '/' + lead
      // The 3 breaks the model after three falling ranks. Only after that
      // can we merge histories without keeping the earlier decision order.
      if (spent.length >= 4 && cache.has(key)) return cache.get(key)
      const past = Array.from(order.slice(0, spent.length), Number)
      const p =
        h.length === 1
          ? [1]
          : label === 'earlier'
            ? mixture(rankPayoffs(h, g, lead, 0, true, true, past)).policy
            : procession(h, g, lead, spent, past)
      let result = 0
      for (const [i, x] of h.entries()) {
        const next = structuredClone(s)
        assert(play(next, 1, order[spent.length]))
        assert(play(next, 0, String(x)))
        result += p[i] * equity(next, [...spent, x])
      }
      result /= p.reduce((a, b) => a + b, 0)
      if (spent.length >= 4) cache.set(key, result)
      return result
    }
    const value = equity(start('stairs'), [])
    close(value, report[label].orders.markers.find((r) => r.order === order).points)
    assert(label === 'earlier' ? value < 0.38 : value > 0.49)
  }
})
