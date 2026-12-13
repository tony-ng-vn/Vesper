import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareTable } from '../server/accords.js'
import { active, bot, play, start, view } from '../server/games.js'
import { firstSale, opal } from '../server/opal.js'
import { prospects } from '../server/prospects.js'
import {
  hasSeat,
  openTwelve,
  resolveTwelve,
  twelveBook,
  twelveSheet,
  twelveStage,
} from '../server/twelve.js'
import { atRoll } from './fixtures.js'

const guests = Array.from({ length: 12 }, (_, i) => ({ id: 'g' + i, name: 'Guest ' + i }))
const lots = [0, 1, 2, 0, 1, 2, 0, 1]
const saved = (x) => JSON.parse(JSON.stringify(x))
const tie = (ids) => ({ ids, score: ids.map(() => 0), winner: -1 })
function playoff(legacy = false, edition = 3) {
  const t = openTwelve(guests, [], edition)
  if (legacy) delete t.draw.opalPriority
  while (t.draw.stage !== 'playoff') {
    const { pairs } = twelveStage(t)
    resolveTwelve(t, pairs.map(tie))
  }
  return saved(t)
}
function fixture(t, ids) {
  const s = start(
    'gems',
    ids.map((id) => t.members.find((p) => p.id === id).name),
  )
  s.lots = lots.slice()
  prepareTable(t, { s, ids })
  return s
}
function reveal(s, a, b) {
  assert(play(s, 0, String(a)))
  assert(play(s, 1, String(b)))
}
function finish(s) {
  while (!s.over) reveal(s, 0, 0)
}
function result(s, ids, record) {
  return { ids, score: s.score, winner: s.winner, observed: s.recalled, record }
}

test('In a new third edition a drawn play-off leaves both scores intact and advances the first buyer', () => {
  const t = playoff()
  const {
    pairs: [ids, other],
  } = twelveStage(t)
  const [high, low] = t.draw.pairs[0]
  const [rank] = t.draw.pairs[1]
  assert.equal(twelveSheet(t, ids[0]).opalPriority, true)
  let s = fixture(t, ids)
  const empty = fixture(t, other)
  assert.equal(s.prepared, undefined)
  assert.match(view(s, 1).hint, /First buyer/)
  reveal(s, 3, 3)
  assert.equal(view(s, 0).firstBuyer, -1)
  const alternatives = [0, 1, 18].map((bid) => {
    const copy = saved(s)
    assert(play(copy, 0, String(bid)))
    assert(!active(copy, 0) && active(copy, 1))
    return view(copy, 1)
  })
  assert.deepEqual(alternatives[0], alternatives[1])
  assert.deepEqual(alternatives[0], alternatives[2])
  reveal(s, 1, 2)
  s = saved(s)
  assert.equal(view(s, 0).firstBuyer, 1)
  assert.match(view(s, 0).hint, /Must win/)
  assert.match(view(s, 1).hint, /draw advances you/)
  reveal(s, 4, 1)
  assert.equal(view(s, 0).firstBuyer, 1)
  finish(s)
  finish(empty)
  assert.deepEqual(s.score, [1, 1])
  assert.equal(s.winner, -1)
  assert.match(view(s, 0).summary, /advances as first buyer/)
  assert.match(view(s, 1).summary, /You advance as first buyer/)
  assert.match(view(empty, 1).summary, /advances on rank/)
  assert.match(view(empty, 0).summary, /You advance on rank/)
  assert.doesNotMatch(view(s, 0).hint, /Must win/)
  resolveTwelve(t, [result(s, ids, 'own'), result(empty, other, 'other')])
  const sheet = twelveSheet(t, ids[0])
  const row = sheet.last
  assert.equal(sheet.stage, 'semi')
  assert.deepEqual(row.advanced, [low, rank])
  assert.deepEqual(row.tables[0], { seeds: [high, low], score: [1, 1], winner: 0, firstBuyer: low })
  assert.equal(row.tables[1].firstBuyer, 0)
  assert(!hasSeat(t, t.members[high - 1]))
  assert(hasSeat(t, t.members[low - 1]))
  assert.equal(t.members.filter((p) => hasSeat(t, p)).length, 4)
  assert.equal(row.record, undefined)
  assert.equal(row.observed, undefined)
  assert.equal(twelveBook(t, ids[1]).rows.at(-1).record, 'own')
  assert.equal(twelveBook(t, other[0]).rows.at(-1).record, 'other')
  const book = twelveBook(t, ids[1])
  assert(!JSON.stringify(book).includes('"other"'))
  assert(!JSON.stringify(book).includes('"observed"'))
  assert(!JSON.stringify(book).includes('"prepared"'))
})

test('Rank still resolves older play-offs and a higher jewel score beats first purchase', () => {
  for (const legacy of [false, true]) {
    const t = playoff(legacy)
    const {
      pairs: [a, b],
    } = twelveStage(t)
    const s = fixture(t, a)
    const high = fixture(t, b)
    for (const table of [s, high]) {
      reveal(table, 1, 3)
      reveal(table, 2, 1)
    }
    if (legacy) {
      assert.equal(twelveSheet(t, a[1]).opalPriority, undefined)
      assert.equal(view(s, 0).firstBuyer, undefined)
      assert.doesNotMatch(view(s, 0).hint, /advances|Must win/)
    }
    reveal(high, 1, 0)
    finish(s)
    finish(high)
    assert.equal(high.winner, 0)
    const [[top, lower], [winner]] = t.draw.pairs
    resolveTwelve(t, [result(s, a), result(high, b)])
    const row = t.draw.rows.at(-1).row
    assert.deepEqual(row.advanced, [legacy ? top : lower, winner])
    assert.equal(row.tables[0].firstBuyer, legacy ? undefined : lower)
    assert.equal(row.tables[1].firstBuyer, undefined)
  }
  for (const edition of [1, 2]) assert(!playoff(false, edition).draw.opalPriority)
})

test('The same order stays neutral in heats, and the higher qualifier keeps the final series tie', () => {
  const t = openTwelve(guests, [], 3)
  while (t.phase !== 'complete') {
    const { game, pairs } = twelveStage(t)
    if (game === 'gems' && t.draw.stage !== 'playoff')
      for (const ids of pairs) {
        const s = fixture(t, ids)
        assert.equal(s.opalPriority, undefined)
        reveal(s, 0, 1)
        assert.equal(view(s, 0).firstBuyer, undefined)
      }
    resolveTwelve(t, pairs.map(tie))
  }
  assert.equal(t.winner, t.members[t.draw.final[0].seed - 1].id)
  assert.deepEqual(
    t.draw.final.map((p) => p.points),
    [3, 3],
  )
})

test('The resident cannot see a lock and changes its continuation only when a purchase is revealed', () => {
  const t = playoff()
  const {
    pairs: [ids],
  } = twelveStage(t)
  const p = t.members.find((a) => a.id === ids[0])
  p.name = 'Noor'
  p.resident = true
  const s = fixture(t, ids)
  const bid = (x, n = 0.41) => atRoll(n, () => bot(x, 0))
  const baseline = bid(s)
  for (let price = 0; price <= 18; price++) {
    const other = saved(s)
    assert(play(other, 1, String(price)))
    assert.equal(bid(other), baseline)
  }
  reveal(s, 0, 3)
  const reset = saved(s)
  delete reset.opalPriority
  reset.prepared[0].draw = -1
  for (let j = 1; j <= 9; j++) assert.equal(bid(s, j / 10), bid(reset, j / 10))
})

test('Before a sale each rank guarantees its value against all nineteen counterbids', () => {
  for (let offset = 0; offset < lots.length; offset++) {
    const order = lots.slice(offset)
    const next = opal(order, 1)
    const values = Array.from(
      { length: 19 },
      (_, i) => i && next.value(1, 18 - i, 18, 1 << (2 * order[0]), 0),
    )
    const solutions = [1, -1].map((rank) => {
      const { weights, expected } = firstSale(order, rank)
      const tie = order.length === 1 ? rank : firstSale(order.slice(1), rank).expected
      assert(Math.abs(weights.reduce((a, b) => a + b) - 1) < 1e-9)
      for (let j = 0; j <= 18; j++) {
        const gain = weights.reduce(
          (sum, p, i) => sum + p * (i === j ? tie : i > j ? values[i] : -values[j]),
          0,
        )
        assert(gain >= expected - 1e-9)
      }
      return expected
    })
    assert(Math.abs(solutions[0] + solutions[1]) < 1e-9)
  }
})

test('Cover that can move fifth to fourth prices the narrower gain in play-off rank', () => {
  const board = [22, 20, 19, 16, 13, 9, 8, 7].map((pieces, j) => ({
    seed: j + 1,
    pieces,
    wins: [4, 3, 3, 2, 2, 1, 1, 0][j],
  }))
  const pairs = [
    [1, 2],
    [5, 7],
    [4, 6],
    [3, 8],
  ]
  const value = (rule) => prospects(board, 5, pairs, 'bingo', rule)(4, 5, 'cover')
  const former = value(false)
  const current = value(true)
  // A loss against six and a win by five put five above four, 19 to 16.
  // A signed transfer reverses just those places, 18 to 17. The rank
  // difference is now .12 of a play-off place, previously .24.
  assert(former.gain > 0)
  assert(Math.abs(former.gain - 2 * current.gain) < 1e-10)

  const early = openTwelve(guests, [], 3)
  while (early.day < 3) resolveTwelve(early, twelveStage(early).pairs.map(tie))
  const [[a], [b]] = early.draw.pairs
  const rate = (rule) =>
    prospects(early.members, early.day, early.draw.pairs, 'gems', rule)(a, b, 'cover')
  assert.deepEqual(rate(false), rate(true))
})

test('The same holdings and purse call for a different offer when the first buyer changes', () => {
  const t = playoff()
  const [ids] = twelveStage(t).pairs
  const p = t.members.find((a) => a.id === ids[0])
  p.name = 'Noor'
  p.resident = true
  const line = (first) => {
    const s = fixture(t, ids)
    s.lots = [0, 0, 0, 1, 1, 1, 2, 2]
    reveal(s, first ? 4 : 0, first ? 0 : 4)
    reveal(s, first ? 0 : 4, first ? 4 : 0)
    return s
  }
  const earlier = line(true),
    later = line(false)
  for (const key of ['lots', 'money', 'score', 'gems', 'prepared'])
    assert.deepEqual(earlier[key], later[key])
  assert.deepEqual(earlier.money, [14, 14])
  assert.deepEqual(earlier.score, [1, 1])
  for (const [draw, price] of [
    [1, 6],
    [-1, 7],
  ]) {
    const { weights } = opal(earlier.lots.slice(2), draw).policy(14, 14, ...earlier.gems)
    assert(Math.abs(weights[price] - 0.908) < 0.001)
  }
  assert.equal(
    atRoll(0.5, () => bot(earlier, 0)),
    '6',
  )
  assert.equal(
    atRoll(0.5, () => bot(later, 0)),
    '7',
  )
})
