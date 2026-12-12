import assert from 'node:assert/strict'
import { test } from 'node:test'
import { auction } from '../public/auction.js'
import { auctionBids } from '../server/bots-sale.js'
import { decide } from '../server/bots.js'
import { bot, start, play, view } from '../server/games.js'
import { atRoll, seeded } from './fixtures.js'

// Independent certificate. Expand all legal pairs, including the prices
// above an opponent's budget. Each verified child bounds a parent cell.
function certificate(lots, draw) {
  if (!lots.length) return (a, b, d) => Math.sign(d) || draw
  const child = certificate(lots.slice(1), draw)
  const row = auction(lots, draw)
  const col = auction(lots, -draw)
  const memo = new Map()
  return (a, b, d) => {
    const id = [lots.join(''), draw, a, b, d].join('/')
    if (memo.has(id)) return memo.get(id)
    const { expected, weights: p } = row.policy(a, b, d)
    const { expected: r, weights: q } = col.policy(b, a, -d)
    assert.ok(Math.abs(expected + r) < 1e-9, id)
    for (const [w, budget] of [
      [p, a],
      [q, b],
    ]) {
      assert.ok(w.length <= budget + 1 && w.every((x) => x >= 0), id)
      assert.ok(Math.abs(w.reduce((a, b) => a + b) - 1) < 1e-9, id)
    }
    const turns = new Float64Array(a + 1)
    const replies = new Float64Array(b + 1)
    for (let i = 0; i <= a; i++)
      for (let j = 0; j <= b; j++) {
        const result = child(i > j ? a - i : a, i < j ? b - j : b, d + Math.sign(i - j) * lots[0])
        turns[i] += result * (q[j] ?? 0)
        replies[j] += result * (p[i] ?? 0)
      }
    assert.ok(Math.max(...turns) <= expected + 1e-9, id)
    assert.ok(Math.min(...replies) >= expected - 1e-9, id)
    memo.set(id, expected)
    return expected
  }
}
test('Silent Auction bounds every legal counterbid on both sides, even when draws decide qualification', () => {
  for (const draw of [-1, 0, 1])
    for (const lots of [
      [2, 6, 4],
      [5, 3, 1],
      [3, 6, 1, 4],
    ]) {
      const check = certificate(lots, draw)
      for (let a = 0; a <= 5; a++)
        for (let b = 0; b <= 5; b++) for (let d = -3; d <= 3; d++) check(a, b, d)
    }
})

test('Expert varies the first bid independently of any rival seal', () => {
  const s = seeded(729, () => start('bid'))
  s.lots = [1, 2, 3, 4, 5, 6]
  const p = auctionBids(s.lots, 15, 15, 0)
  assert.ok(p.filter((x) => x > 0).length > 1)
  const bids = Array.from({ length: 64 }, (_, i) => atRoll((i + 0.5) / 64, () => bot(s, 0, 'expert')))
  assert.ok(new Set(bids).size > 1)
  for (const amount of ['0', '15']) {
    const hidden = structuredClone(s)
    assert.ok(play(hidden, 1, amount))
    assert.deepEqual(view(s, 0).actions, view(hidden, 0).actions)
    assert.deepEqual(
      bids,
      bids.map((_, i) => atRoll((i + 0.5) / 64, () => bot(hidden, 0, 'expert'))),
    )
  }
})

test('a winning tiebreak changes the budget for the fourth lot without changing a sealed bid', () => {
  const s = seeded(66, () => start('bid'))
  s.lots = [1, 4, 5, 2, 3, 6]
  for (const [a, b] of [
    [0, 11],
    [12, 0],
    [0, 0],
  ]) {
    assert.ok(play(s, 0, String(a)))
    assert.ok(play(s, 1, String(b)))
  }
  assert.deepEqual(s.money, [3, 4])
  assert.deepEqual(s.score, [4, 1])
  const next = (stakes = 1) => atRoll(0.5, () => decide({ ...view(s, 0), stakes }, 'expert'))
  assert.equal(next(0), '1')
  assert.equal(next(), '0')
  assert.ok(play(s, 1, '4'))
  assert.equal(next(), '0')
})
