import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rankSeats, settleHeat } from '../public/programme.js'
import { prepareTable } from '../server/accords.js'
import { start, play, bot, view } from '../server/games.js'
import { opal, railKey } from '../server/opal.js'
import { prices } from '../server/opal-book.js'
import { prospects } from '../server/prospects.js'
import { atRoll } from './fixtures.js'

const score = (v) => v.reduce((sum, n) => sum + n * n, 0)
const take = (v, k) => v.map((n, j) => (j === k ? n + 1 : n))
const modes = [-1, -0.5, 0, 0.5, 1]
const close = (x, y) => assert(Math.abs(x - y) < 1e-9, [x, y].join(' versus '))

// Independently expand both players' entire legal bid sets. At every
// child verify both bounds against all pure deviations, including bids
// higher than the opposing purse. No packed counts or price shortcuts.
function certify(lots, draw) {
  if (!lots.length) return (a, b, x, y) => Math.sign(score(x) - score(y)) || draw
  const child = certify(lots.slice(1), draw)
  const row = opal(lots, draw),
    col = opal(lots, -draw)
  const memo = new Map()
  return (a, b, x, y) => {
    const id = [a, b, ...x, ...y].join(',')
    if (memo.has(id)) return memo.get(id)
    const { weights: p, expected } = row.policy(a, b, x, y)
    const { weights: q, expected: reverse } = col.policy(b, a, y, x)
    close(expected, -reverse)
    const minByBid = new Float64Array(a + 1).fill(1)
    const bids = new Float64Array(a + 1),
      answers = new Float64Array(b + 1)
    for (const w of [p, q]) {
      assert(w.every((n) => n >= 0))
      close(
        w.reduce((s, n) => s + n),
        1,
      )
    }
    for (let i = 0; i <= a; i++)
      for (let j = 0; j <= b; j++) {
        const result = child(
          i > j ? a - i : a,
          i < j ? b - j : b,
          i > j ? take(x, lots[0]) : x,
          i < j ? take(y, lots[0]) : y,
        )
        bids[i] += result * (q[j] ?? 0)
        answers[j] += result * (p[i] ?? 0)
        minByBid[i] = Math.min(minByBid[i], result)
      }
    close(Math.max(...bids), expected)
    close(Math.min(...answers), expected)
    for (let i = 0; i <= a; i++)
      assert.equal(row.secure(a, b, x, y, i, expected - 1e-9), minByBid[i] >= expected - 1e-9)
    memo.set(id, expected)
    return expected
  }
}
test('Jewels admit both bounds after every continuation, including non-neutral draws', () => {
  for (const draw of modes) {
    const check = certify([0, 1, 2, 0], draw)
    for (let a = 0; a <= 5; a++) for (let b = 0; b <= 5; b++) check(a, b, [1, 0, 0], [0, 1, 1])
  }
})

test('The opening table covers every legal order, discard suffix and draw value', () => {
  const keys = new Set()
  let deals = 0
  function visit(lots, remain) {
    if (lots.length === 8) deals++
    if (lots.length >= 3)
      for (const draw of modes) {
        const key = railKey(lots, draw)
        const w = prices[key]
        assert(w.length <= 19 && w.every((p) => p >= 0))
        close(
          w.reduce((x, y) => x + y),
          1,
        )
        keys.add(key)
      }
    for (let j = 0; j < 3; j++)
      if (remain[j]) {
        remain[j]--
        visit([...lots, j], remain)
        remain[j]++
      }
  }
  visit([], [3, 3, 2])
  assert.equal(deals, 560)
  assert.equal(keys.size, 2965)
  assert.equal(Object.keys(prices).length, keys.size)
})

const lots = [0, 1, 2, 0, 1, 2, 0, 1]
function table(t, pair) {
  const entrants = pair.map((seed) => t.members[seed - 1])
  const s = start(
    'gems',
    entrants.map((p) => p.name),
  )
  s.lots = lots
  prepareTable(t, { s, ids: entrants.map((p) => p.id) })
  return JSON.parse(JSON.stringify(s))
}
const bid = (s, roll = 0.45) => atRoll(roll, () => bot(s, 0))
const member = (name, i) => ({
  id: 'p' + i,
  seed: i + 1,
  name,
  alive: true,
  resident: name !== 'Guest',
})

test('The same resident bids differently facing a guest with and without its own cover', () => {
  const pieces = [6, 3, 3, 0, 0, 3, 6, 3, 4, 1, 1, 6]
  const members = [
    'Iona',
    'Iris',
    'Juno',
    'Mara',
    'Mercer',
    'Noor',
    'Rook',
    'Silas',
    'Guest',
    'Sol',
    'Edda',
    'Sable',
  ].map(member)
  for (const p of members) {
    p.pieces = pieces[p.seed - 1]
    p.wins = +(p.pieces === 6)
  }
  const make = (signed) =>
    table(
      {
        members,
        phase: 'main',
        day: 2,
        draw: {
          pairs: [
            [2, 5],
            [11, 1],
            [6, 9],
            [4, 7],
            [10, 3],
            [8, 12],
          ],
          desk: { signed, swaps: [] },
        },
      },
      [6, 9],
    )
  const uncovered = make([]),
    insured = make([[8, 6]])
  assert.equal(uncovered.prepared[0].draw, 0)
  assert.equal(insured.prepared[0].draw, -0.5)
  assert.equal(insured.prepared[1], null)
  assert.deepEqual(view(uncovered, 0), view(insured, 0))
  assert.equal(view(insured, 1).prepared, undefined)
  assert.equal(bid(uncovered), '4')
  assert.equal(bid(insured), '5')
  const hidden = make([
    [8, 6],
    [1, 2],
    [7, 10],
  ])
  assert.deepEqual(hidden.prepared, insured.prepared)
  for (let amount = 0; amount <= 18; amount++) {
    const pending = structuredClone(hidden)
    assert(play(pending, 1, String(amount)))
    assert.deepEqual(view(pending, 0), view(insured, 0))
    assert.equal(bid(pending), bid(insured))
  }
})

test('The third-heat draw forecast agrees with all 243 outcomes at five other tables', () => {
  const players = [12, 9, 8, 6, 6, 6, 6, 6, 4, 4, 3, 2].map((pieces, i) => ({
    pieces,
    wins: Math.floor(pieces / 6),
    seed: i + 1,
  }))
  const pairs = [
    [5, 11],
    [2, 3],
    [7, 4],
    [6, 8],
    [9, 12],
    [1, 10],
  ]
  const f = prospects(players, 3, pairs, 'gems')
  const form = (n) => {
    const { wins, pieces } = players[n - 1]
    return 0.095 * Math.tanh((wins + pieces / 6 - 2) * 0.58)
  }
  for (const partner of [null, 6, 1]) {
    const values = [11, 0, 5].map((winner) => {
      let value = 0
      for (let code = 0; code < 243; code++) {
        let chance = 1
        const tables = pairs.map(([a, b], i) => {
          if (!i) return { seeds: [a, b], winner }
          const r = Math.floor(code / 3 ** (i - 1)) % 3
          const p = 0.5 + form(a) - form(b)
          chance *= !r ? 0.4 : 0.6 * (r === 1 ? p : 1 - p)
          return { seeds: [a, b], winner: [0, a, b][r] }
        })
        const pay = settleHeat(tables, [], partner ? [[5, partner]] : [])
        const order = players
          .map((p) => ({
            seed: p.seed,
            alive: true,
            pieces: p.pieces + pay[p.seed],
            wins: p.wins + Number(tables.some((t) => t.winner === p.seed)),
          }))
          .sort(rankSeats)
        const rank = order.findIndex((p) => p.seed === 5)
        value += chance * (rank < 4 ? 1 : rank < 8 ? 0.6 : 0.4) * (0.48 + 0.04 * order[rank].pieces)
      }
      return value
    })
    const [loss, tie, win] = values
    close(f(5, partner, 'draw'), (2 * tie - win - loss) / (win - loss))
  }
})
test('A cut and a tied final follow the beneficiary even as positions change', () => {
  const members = ['Mara', 'Perrin'].map(member)
  const duel = table({ members, phase: 'duel', draw: {} }, [2, 1])
  const final = (a, b) =>
    table(
      {
        members,
        phase: 'final',
        draw: {
          final: [
            { seed: 1, points: a },
            { seed: 2, points: b },
          ],
          leg: 3,
        },
      },
      [2, 1],
    )
  const tied = final(2, 2),
    leading = final(1, 3)
  assert.deepEqual(
    duel.prepared.map((p) => p.draw),
    [1, -1],
  )
  assert.deepEqual(
    tied.prepared.map((p) => p.draw),
    [-1, 1],
  )
  assert.deepEqual(
    leading.prepared.map((p) => p.draw),
    [1, -1],
  )
  assert.equal(bid(duel), '5')
  assert.equal(bid(tied), '4')
  assert.equal(bid(leading), '5')
})

test('A report can change the price only when the extra coin preserves the match value', () => {
  const s = start('gems', ['Juno', 'Mercer'])
  s.skill = 'expert'
  s.lots = [2, 0, 0, 1, 1, 2, 1, 0]
  const history = [
    [1, 1],
    [0, 0],
    [4, 1],
    [1, 1],
    [1, 4],
  ]
  for (const [a, b] of history) assert(play(s, 0, String(a)) && play(s, 1, String(b)))
  const choose = (prediction) => {
    const facts = prediction == null ? [] : [...history.map((r) => r[1]), prediction]
    s.prepared = [{ name: 'Juno', game: 'gems', facts, draw: 0 }, null]
    return bid(s)
  }
  assert.equal(choose(), '6')
  assert.equal(choose(6), '7')
  assert.equal(choose(13), '6')
})
