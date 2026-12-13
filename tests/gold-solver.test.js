import test from 'node:test'
import assert from 'node:assert/strict'
import { start, play, view, bot } from '../server/games.js'
import { goldGame } from '../public/gold.js'
import { goldOpening } from '../server/gold-prices.js'
import { count, key, deal } from '../server/gold-opening.js'
import { seeded, atRoll } from './fixtures.js'

const tolerance = 3e-8
function seal(s, i, j) {
  assert.ok(play(s, 0, String(i)))
  assert.ok(play(s, 1, String(j)))
}
// Independent check. Enumerate the dealer’s actual legal continuations.
// The value of each matrix is pinned between two demonstrated strategies.
function inspect(s, cut) {
  if (s.over) return Math.sign(s.score[0] - s.score[1]) || cut
  const solve = (seat, draw) =>
    goldGame(s.lots, draw).solve(s.round - 1, s.cache[seat], s.coins[seat], s.coins[1 - seat])
  const a = solve(0, cut),
    b = solve(1, -cut)
  assert.ok(Math.abs(a.expected + b.expected) < tolerance)
  for (const p of [a, b]) {
    assert.ok(p.policy.every((w) => w >= 0 && w <= 1 + tolerance))
    assert.ok(Math.abs(p.policy.reduce((sum, w) => sum + w, 0) - 1) < tolerance)
  }
  const n = view(s, 0).actions.length,
    m = view(s, 1).actions.length
  assert.equal(a.policy.length, n)
  assert.equal(b.policy.length, m)
  const income = new Float64Array(m)
  for (let i = 0; i < n; i++) {
    let payment = 0
    for (let j = 0; j < m; j++) {
      const next = structuredClone(s)
      seal(next, i, j)
      const payout = inspect(next, cut)
      assert.ok(Math.abs(payout - a.board[i * 5 + j]) < tolerance)
      assert.ok(Math.abs(payout + b.board[j * 5 + i]) < tolerance)
      payment += b.policy[j] * payout
      income[j] += a.policy[i] * payout
    }
    assert.ok(payment <= a.expected + tolerance)
  }
  assert.ok(income.every((v) => v >= a.expected - tolerance))
  return a.expected
}

test('All fifth- and sixth-sale prices agree with the live dealer, including an empty purse and cut ties', () => {
  seeded(884019, () => {
    for (const history of [
      [
        [0, 1],
        [2, 2],
        [3, 1],
        [1, 2],
      ],
      [
        [4, 2],
        [3, 3],
        [4, 1],
        [4, 2],
      ],
      [
        [0, 4],
        [0, 4],
        [0, 4],
        [1, 0],
      ],
      [
        [4, 4],
        [4, 4],
        [4, 4],
        [0, 0],
      ],
    ]) {
      const s = start('bound')
      for (const pair of history) seal(s, ...pair)
      for (const cut of [0, 1, -1]) inspect(s, cut)
    }
  })
})

test('Opening weights cover every deal under every renaming of red, blue and yellow', () => {
  for (let i = 0; i < count; i++) {
    const lots = deal(i)
    assert.equal(key(lots), i)
    for (const names of [
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ])
      assert.equal(key(lots.map(([c, q]) => [names[c], q])), i)
    for (const cut of [-1, 0, 1]) {
      const p = goldOpening(lots, cut)
      assert.equal(p.length, 5)
      assert.ok(p.every((x) => Number.isInteger(x) && x >= 0))
      assert.equal(
        p.reduce((a, b) => a + b),
        255,
      )
    }
  }
})

test('The last bid protects a sure win even after repeated passes or ones', () => {
  // The cheapest bet against a repeated offer can lose to a switch.
  // Each pair lists our earlier offer, then the rival's, in sale order.
  for (const [rail, history] of [
    ['B4 Y4 R4 Y6 B4 R4', '21 21 01 21 22'],
    ['Y4 R4 B8 Y6 B4 R6', '04 10 31 04 34'],
    ['B6 R6 B8 Y4 R4 Y6', '10 20 20 00 30'],
    ['Y6 Y6 B6 R4 R4 B4', '21 41 01 01 21'],
  ]) {
    const s = start('bound')
    s.lots = rail.split(' ').map(([c, q]) => ['RBY'.indexOf(c), Number(q)])
    for (const [i, j] of history.split(' ')) seal(s, i, j)
    const secure = []
    for (const { id: i } of view(s, 0).actions) {
      const outcomes = []
      for (const { id: j } of view(s, 1).actions) {
        const end = structuredClone(s)
        seal(end, i, j)
        outcomes.push(end.winner)
      }
      if (outcomes.every((w) => w === 0)) secure.push(i)
    }
    assert.deepEqual(secure, ['4'])
    for (const skill of ['relaxed', 'house', 'expert'])
      for (const roll of [0.001, 0.25, 0.5, 0.999])
        assert.equal(
          atRoll(roll, () => bot(s, 0, skill)),
          '4',
          skill + ' ' + rail,
        )
  }
})
