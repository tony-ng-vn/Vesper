import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, view, play } from '../server/games.js'
import { marketPolicy } from '../server/bots-market.js'
import { scoreQuestion } from '../public/ruling.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'

const values = [2, 5, 9]
const layouts = [
  [2, 5, 9],
  [2, 9, 5],
  [5, 2, 9],
  [5, 9, 2],
  [9, 2, 5],
  [9, 5, 2],
]
// Compute both payouts together, independent of the production income function.
function trade(x, y, a, b) {
  const has = [+(a > 0 && x === 2), +(b > 0 && y === 2)]
  const gain =
    x === y
      ? [Math.floor(x / 2), Math.floor(y / 2)]
      : has[0] && y === 9
        ? [11, 0]
        : has[1] && x === 9
          ? [0, 11]
          : [x, y]
  return { gain, left: [a - has[0], b - has[1]], has }
}
test('Every public price order, warrant count and commitment pair survives a split, a catch and a restore', () => {
  for (const prices of layouts)
    for (let a = 0; a <= 3; a++)
      for (let b = 0; b <= 3; b++) {
        for (const x of values)
          for (const y of values) {
            let s = start('stock')
            s.prices[0] = prices
            s.warrants = [a, b]
            const left = String(prices.indexOf(x)),
              right = String(prices.indexOf(y))
            const holding = structuredClone(view(s, 1))
            assert.deepEqual(holding.market, { prices, warrants: [a, b] })
            assert.ok(play(s, 0, left))
            assert.equal(play(s, 0, left), false)
            assert.deepEqual(view(s, 1), holding)
            s = JSON.parse(JSON.stringify(s))
            assert.ok(play(s, 1, right))
            const expected = trade(x, y, a, b)
            assert.deepEqual(s.warrants, expected.left)
            assert.deepEqual(s.score, expected.gain)
            assert.deepEqual(s.ruling.spent, expected.has)
            assert.equal(s.round, 2)
            for (const seat of [0, 1]) {
              const why = scoreQuestion('stock', seat, 1, s.ruling, String)
              assert.match(why, /<details/)
              if (expected.gain.includes(11)) assert.match(why, /both prices/)
            }
          }
      }
})

test('Every reachable Ticker policy pins the match value against every pure response at both seats', () => {
  const seen = new Set()
  let maxError = 0
  function check(days, d, a, b) {
    if (!days) return Math.sign(d)
    const key = [days, d, a, b].join('/')
    const { p, v } = marketPolicy(days, d, a, b)
    if (seen.has(key)) return v
    seen.add(key)
    assert.ok(p.every((w) => w >= 0 && w < 1 + 1e-10))
    assert.ok(Math.abs(p[0] + p[1] + p[2] - 1) < 1e-10)
    const reply = marketPolicy(days, -d, b, a)
    const lower = [0, 0, 0],
      upper = [0, 0, 0]
    values.forEach((x, i) =>
      values.forEach((y, j) => {
        const { gain, left } = trade(x, y, a, b)
        const child = check(days - 1, d + (days === 1 ? 2 : 1) * (gain[0] - gain[1]), ...left)
        lower[j] += p[i] * child
        upper[i] += reply.p[j] * child
      }),
    )
    maxError = Math.max(
      maxError,
      Math.abs(v - Math.min(...lower)),
      Math.abs(v - Math.max(...upper)),
      Math.abs(v + reply.v),
    )
    assert.ok(maxError < 1e-9, key + ' ' + maxError)
    return v
  }
  assert.ok(Math.abs(check(9, 0, 3, 3)) < 1e-10)
  assert.ok(marketPolicy(9, 0, 3, 3).p.every((x) => x > 0.15))
  assert.ok(seen.size > 2000)
})

test('An owner can review the public risk before seeing a result, without the rival’s sealed order', () => {
  const users = { a: {}, b: {} }
  const m = { s: start('stock'), ids: ['a', 'b'], human: true }
  m.s.prices[0] = values
  m.record = beginRecord(m, users)
  for (let d = 0; d < 9; d++) {
    const prices = m.s.prices[d % 3]
    assert.ok(recordMove(m, 1, String(prices.indexOf(9)), 'human'))
    assert.ok(recordMove(m, 0, String(prices.indexOf(2)), 'human'))
  }
  assert.ok(m.s.over)
  assert.deepEqual(m.s.score, [47, 63])
  assert.deepEqual(m.s.warrants, [0, 3])
  const record = completeRecord('private', m, users)
  const a = playerRecord(record, 'a')
  assert.equal(a.events.length, 9)
  assert.deepEqual(a.events[0].before.market, { prices: values, warrants: [3, 3] })
  assert.equal(a.events[0].before.pending, undefined)
  assert.equal(a.events[0].before.log, undefined)
  assert.match(coach(a, a.events[0], 0), /take all 11 against Tea/)
  const b = playerRecord(record, 'b')
  assert.match(coach(b, b.events[0], 0), /warrant on Silk/)
  assert.match(coach(b, b.events[3], 3), /out of warrants/)
})

test('An original Ticker save keeps prices hidden and pays the 9 against a 2 through the last bell', () => {
  const s = start('stock')
  delete s.warrants
  s.prices = [values, values, values]
  assert.equal(view(s, 0).market, undefined)
  assert.match(view(s, 1).previousRules, /previous prices/)
  for (let i = 0; i < 9; i++) {
    assert.ok(play(s, 1, '0'))
    assert.ok(play(s, 0, '2'))
  }
  assert.deepEqual(s.score, [81, 18])
  assert.equal(s.winner, 0)
  assert.equal(s.ruling.spent, undefined)
})

test('The final bell doubles a rounded share, a catch and normal returns for both seats', () => {
  for (const [x, y, gain] of [
    [9, 9, [8, 8]],
    [2, 2, [2, 2]],
    [2, 9, [22, 0]],
    [9, 2, [0, 22]],
    [2, 5, [4, 10]],
    [5, 9, [10, 18]],
  ]) {
    const s = start('stock')
    s.prices = [values, values, values]
    for (let d = 1; d < 9; d++) {
      assert.ok(play(s, 0, '1') && play(s, 1, '1'))
    }
    assert.match(view(s, 1).hint, /Final ×2/)
    assert.ok(play(s, 0, String(values.indexOf(x))))
    assert.ok(play(s, 1, String(values.indexOf(y))))
    assert.ok(s.over)
    assert.deepEqual(s.ruling.gain, gain)
    for (const i of [0, 1]) {
      const text = scoreQuestion('stock', i, 9, s.ruling, String)
      assert.match(text, /final bell/)
      if (x === 9 && y === 9) assert.match(text, /down to 4 before doubling/)
      if (gain.includes(22)) assert.match(text, /Eleven doubled to 22/)
    }
  }
})
