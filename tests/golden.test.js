import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, play, view, bot } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'
import { formulaPlan } from '../public/deduction.js'
import { formulaChart, formulaRank, handRank, threeDigitHands } from '../public/formula-pairs.js'
import { responses } from '../server/formula-strategy.js'
import { exactDeal, lastPoint } from '../scripts/golden.js'
import { atRoll, seeded } from './fixtures.js'

function deal() {
  const s = seeded(571, () => start('formula'))
  s.target = 32
  s.offers = [1, 4]
  s.h = [
    [5, 5, 5],
    [9, 8, 7],
  ]
  return s
}
function moves(s, seat, list) {
  for (const id of list) assert(play(s, seat, String(id)), JSON.stringify([seat, id]))
}
const digits = (s, i) => view(s, i).strip.map((c) => c.text)

test('Matching claims survive a save and expose nothing to the other seat before both lock', () => {
  const s = deal()
  const prior = structuredClone(view(s, 0))
  assert(!play(s, 1, 'pair9'))
  assert(!play(s, 1, '0'))
  for (const id of ['pair1', 'pair4']) {
    const t = structuredClone(s)
    moves(t, 1, [id])
    assert(!play(t, 1, 'pair1'))
    assert.equal(view(t, 1).sealed, id)
    assert.deepEqual(view(t, 0), prior)
    t.h[1] = [2, 3, 6]
    assert.deepEqual(view(t, 0), prior)
  }
  moves(s, 1, ['pair4'])
  const t = JSON.parse(JSON.stringify(s))
  moves(t, 0, ['pair4'])
  const u = deal()
  moves(u, 0, ['pair4'])
  moves(u, 1, ['pair4'])
  assert.deepEqual(t, u)
  assert.deepEqual(t.pending, [null, null])
  assert.match(t.log[0], /Both claimed 4 & 4/)
  assert.deepEqual(digits(t, 0), [5, 5, 5])
  const waiting = view(t, 1)
  moves(t, 0, [0, '×'])
  assert.deepEqual(view(t, 1), { ...waiting, rev: waiting.rev + 2 })
  assert.match(view(t, 0).hint, /Total 5 ×/)
  assert(!play(t, 0, 'bank'))
  moves(t, 0, [0, '+', 0])
  assert.equal(t.turn, 1)
  assert.equal(t.val[0], 30)
  assert.equal(t.log.length, 1)
  assert.doesNotMatch(view(t, 1).hint, /30/)
})

test('A blocked three-digit hand ends at the last tile and an exact tie gives no points', () => {
  const s = deal()
  s.target = 20
  s.offers = [5, 8]
  s.h = [
    [2, 3, 4],
    [4, 1, 4],
  ]
  moves(s, 0, ['pair8'])
  moves(s, 1, ['pair8'])
  assert.equal(s.size, 3)
  moves(s, 0, [0, '+', 0, '×', 0])
  assert.equal(s.val[0], 20)
  assert.equal(s.turn, 1)
  assert(!play(s, 0, 'bank'))
  moves(s, 1, [0, '+', 0, '×', 0])
  assert.deepEqual(s.score, [0, 0])
  assert.match(s.log[0], /20 in 3 versus 20 in 3.*Tie/)
  assert.equal(s.turn, -1)
  assert.equal(s.round, 2)
  assert.equal(s.size, 3)
  assert.equal(s.offers.length, 2)
  assert(s.offers[0] < s.offers[1])
})

test('A split gives each seat the chosen pair and shorter expressions break equal distances', () => {
  const s = deal()
  s.target = 37
  s.h = [
    [5, 7, 8],
    [5, 7, 8],
  ]
  moves(s, 0, ['pair1'])
  moves(s, 1, ['pair4'])
  assert.deepEqual(digits(s, 0), [5, 7, 8, 1, 1])
  assert.deepEqual(digits(s, 1), [5, 7, 8, 4, 4])
  moves(s, 0, [0, '×', 0])
  assert(!play(s, 0, 'bank'))
  moves(s, 0, ['+', 1, '+', 1, 'bank'])
  moves(s, 1, [2, '×', 2, '+', 0, 'bank'])
  assert.match(s.log[0], /37 in 4 versus 37 in 3.*Fewer digits/)
  assert.deepEqual(s.score, [0, 1])
  assert.equal(s.turn, -1)
  assert.deepEqual(s.val, [null, null])
  assert.deepEqual(
    s.h.map((h) => h.length),
    [3, 3],
  )
})

test('Old five-digit saves still tie on distance alone and keep the old deal', () => {
  const s = deal()
  delete s.offers
  delete s.size
  s.turn = 0
  s.target = 37
  s.used = []
  s.h = [
    [5, 7, 8, 1, 1],
    [5, 7, 8, 4, 4],
  ]
  moves(s, 0, [0, '×', 0, '+', 1, '+', 1, 'bank'])
  moves(s, 1, [2, '×', 2, '+', 0, 'bank'])
  assert.deepEqual(s.score, [0, 0])
  assert.equal(s.log[0], 'Target 37  ·  37 versus 37')
  assert.equal(s.turn, 0)
  assert.equal(s.offers, undefined)
  assert.match(view(s, 0).previousRules, /five digits/)
  assert.deepEqual(
    s.h.map((h) => h.length),
    [5, 5],
  )
  let steps = 0
  while (!s.over) {
    assert(++steps <= 36)
    moves(s, s.turn, [bot(s, s.turn, 'expert')])
  }
  assert.equal(s.round, 3)
})

function review(s, left, right, expression = []) {
  const users = { left: {}, right: {} }
  const m = { s, ids: Object.keys(users) }
  m.record = beginRecord(m, users)
  assert(recordMove(m, 0, left, 'human'))
  const first = m.record.events[0]
  assert(!first.after)
  assert.equal(coach({ seat: 0, game: 'formula' }, first), '')
  assert(recordMove(m, 1, right, 'human'))
  const a = playerRecord(completeRecord('pair', m, users), 'left')
  const before = coach(a, a.events[0])
  for (const id of expression) assert(recordMove(m, 0, String(id), 'human'))
  const b = playerRecord(completeRecord('pair', m, users), 'left')
  assert.equal(before, coach(b, b.events[0]))
  assert(b.events.every((e) => e.seat === 0))
  return b
}

test('Review explains a denial using public rolls and the player’s own arithmetic', () => {
  const a = review(deal(), 'pair4', 'pair4', [0, '×', 0, '+', 0])
  const s = deal()
  s.h[1] = [3, 6, 6]
  const b = review(s, 'pair4', 'pair4')
  const note = coach(a, a.events[0])
  assert.equal(note, coach(b, b.events[0]))
  assert.match(note, /5 × 5 \+ 5 = 30/)
  assert.match(note, /5 × 5 \+ 5 \+ 1 \+ 1 = 32/)
  assert.match(note, /607 of 729/)
  const u = deal()
  u.target = 37
  u.h[0] = [5, 7, 8]
  const c = review(u, 'pair4', 'pair1', [0])
  assert.match(coach(c, c.events[0]), /8 × 4 \+ 5 = 37/)
  assert.match(coach(c, c.events[1]), /fewer digits.*3 instead of 4/)
})

test('Two public deals have integer best-response certificates for every private hand', () => {
  assert.equal(threeDigitHands.length, 165)
  assert.equal(
    threeDigitHands.reduce((n, row) => n + row.weight, 0),
    729,
  )
  assert.deepEqual(exactDeal(), {
    pickOnes: 45,
    fives: { ones: [46, 3, 680], fours: [312, 152, 265] },
    six: { ones: [49, 38, 642], fours: [464, 99, 166] },
  })
  assert.deepEqual(lastPoint(), {
    tied: { ones: [179, 280, 270], fours: [353, 76, 300] },
    ahead: { ones: [182, 358, 189], fours: [260, 88, 381] },
    behind: { ones: [188, 286, 255], fours: [368, 109, 252] },
  })
})

test('Expert can refuse an exact total and reacts to match score from either seat', () => {
  const s = deal()
  s.round = 3
  const pick = (i, skill = 'expert') => atRoll(0.5, () => bot(s, i, skill))
  assert.equal(pick(0, 'house'), 'pair1')
  assert.equal(pick(0), 'pair4')
  s.h = [
    [5, 7, 8],
    [5, 7, 8],
  ]
  s.target = 37
  for (const score of [
    [0, 0],
    [2, 1],
    [0, 1],
  ]) {
    s.score = score
    for (let i = 0; i < 2; i++) assert.equal(pick(i), score[i] > score[1 - i] ? 'pair1' : 'pair4')
  }
})

test('Cumulative score buckets agree with direct enumeration across asymmetric stakes', () => {
  for (const [t, x, y, win, loss] of [
    [32, 1, 4, 1, 1],
    [37, 1, 4, 0, 1],
    [42, 2, 9, 1, 0.35],
  ]) {
    const chart = formulaChart(t, x, y)
    const { base, left, right, weights } = chart
    const rival = weights.map((_, j) => ((j * 17) % 23) / 22)
    const h = responses(chart)
    h.against(rival, win, loss)
    const score = (a, b) => (a < b ? win : a > b ? -loss : 0)
    for (const i of weights.keys()) {
      let a = 0,
        b = 0
      for (const [j, w] of weights.entries()) {
        const block = score(base[i], base[j])
        a += w * (rival[j] * block + (1 - rival[j]) * score(left[i], right[j]))
        b += w * ((1 - rival[j]) * block + rival[j] * score(right[i], left[j]))
      }
      assert(Math.abs(h.a[i] - a) < 1e-12)
      assert(Math.abs(h.b[i] - b) < 1e-12)
    }
  }
})

test('Arithmetic rank and positional planning agree for repeated digits and every target', () => {
  for (const cards of [
    [1, 1, 1],
    [5, 7, 8],
    [9, 9, 9, 9, 9],
    [1, 1, 1, 9, 9],
    [2, 5, 8, 6, 6],
  ]) {
    for (let target = 11; target <= 47; target++) {
      const proof = {}
      formulaPlan('Target ' + target + '  ·  Total —  ·  0 of ' + cards.length, cards, true, proof)
      assert.equal(formulaRank(target, proof.value, proof.digits), handRank(cards, target))
    }
  }
  assert.equal(handRank([0, 1, 2], 32), undefined)
  assert.equal(handRank([1, 2, 3], 48), undefined)
  assert.equal(formulaPlan('Target 32  ·  Total —  ·  0 of 3', [2, 3]), undefined)
})
