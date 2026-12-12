import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, play, view, bot } from '../server/games.js'
import { tempo, training } from '../server/bots-tempo.js'

function atRoll(u, action) {
  const old = Math.random
  try {
    Math.random = () => u
    return action()
  } finally {
    Math.random = old
  }
}

test('The Procession has the same complete distribution against an unseen shuffle even after adaptive reveals', () => {
  // Derive the payoff from legal play, including consecutive undercuts.
  const cards = Array.from({ length: 8 }, (_, j) => String(j + 1))
  const pay = cards.map((a) =>
    cards.map((b) => {
      const s = start('stairs')
      assert.ok(play(s, 0, a))
      assert.ok(play(s, 1, b))
      return s.score[0] - s.score[1]
    }),
  )
  function histogram(adaptive) {
    const counts = Array(49).fill(0)
    function visit(x, y, margin, last) {
      if (!x) {
        counts[margin + 24]++
        return
      }
      // Choose before learning the next rival card. The adaptive policy
      // changes its pick using both the last revealed rank and the lead.
      let a = adaptive ? (last + margin + 32) % 8 : 0
      while (!(x & (1 << a))) a = (a + 1) % 8
      for (let b = 0; b < 8; b++)
        if (y & (1 << b)) visit(x ^ (1 << a), y ^ (1 << b), margin + pay[a][b], b)
    }
    visit(255, 255, 0, 0)
    return counts
  }
  const all = histogram(false)
  assert.equal(
    all.reduce((a, b) => a + b, 0),
    40320,
  )
  assert.equal(all[24], 5906)
  assert.equal(
    all.slice(25).reduce((a, b) => a + b, 0),
    17207,
  )
  assert.deepEqual(all, histogram(true))
  assert.deepEqual(all, [...all].reverse())
})

test('Borrowed Time samples only legal bids under every indexed balance, including the last bell', () => {
  let count = 0
  for (let n = 1; n <= 7; n++)
    for (let d = -7; d <= 7; d++)
      for (let x = 0; x <= 20; x++)
        for (let y = 0; y <= 20; y++) {
          const row = tempo(n, d, x, y)
          if (Math.abs(d) > Math.min(n, 7 - n)) {
            assert.equal(row, undefined)
            continue
          }
          count++
          assert.equal(row.length, x + 1)
          assert.ok(row.some(Boolean))
          assert.ok(row.every((w, k) => !w || k <= y + 1))
          if (n === 1 || !y || !x) assert.equal(row[Math.min(x, y + 1)], 255)
        }
  assert.equal(count, training.states)
  const s = start('bells')
  // Several points across the unit interval check the live
  // sampler. After a rival commits, the policy must remain unchanged.
  for (const u of [0.01, 0.22, 0.4, 0.59, 0.81, 0.98]) {
    const row = tempo(7, 0, 20, 20)
    let q = u * row.reduce((a, b) => a + b, 0)
    const expected = String(row.findIndex((w) => (q -= w) < 0))
    assert.equal(
      atRoll(u, () => bot(s, 0, 'expert')),
      expected,
    )
    const sealed = structuredClone(s)
    assert.ok(play(sealed, 1, '19'))
    assert.equal(
      atRoll(u, () => bot(sealed, 0, 'expert')),
      expected,
    )
  }
})

test('Backward enumeration of all counterbids agrees with the exported Borrowed Time guarantee', () => {
  // Independent best reply to the shipped byte weights. A rival may choose
  // any legal bid, including overspending by more than one second.
  const seen = new Map()
  function value(n, d, x, y) {
    if (!n || Math.abs(d) > n) return Math.sign(d)
    const key = [n, d, x, y].join(',')
    if (seen.has(key)) return seen.get(key)
    const bids = tempo(n, d, x, y)
    const total = bids.reduce((a, b) => a + b, 0)
    let result = Infinity
    for (let rival = 0; rival <= y; rival++) {
      let score = 0
      for (let us = 0; us <= x; us++)
        if (bids[us]) {
          score += bids[us] * value(n - 1, d + Math.sign(us - rival), x - us, y - rival)
        }
      result = Math.min(result, score / total)
    }
    seen.set(key, result)
    return result
  }
  const worst = value(7, 0, 20, 20)
  assert.ok(Math.abs(worst - training.worst) < 1e-6)
  assert.ok(worst >= training.base - training.budget)
  assert.ok((1 + worst) / 2 >= 0.42)
})

function deal(n) {
  const s = start('bingo')
  s.lots = [0, 1, 3, 4, 6, 5, 7, 2, 8]
  const moves = [
    [4, 1],
    [3, 1],
    [0, 4],
    [1, 3],
    [1, 3],
    [1, 1],
    [2, 2],
  ]
  for (const [a, b] of moves.slice(0, n)) {
    assert.ok(play(s, 0, String(a)))
    assert.ok(play(s, 1, String(b)))
  }
  return s
}

test('Guild Marks values a forced line and respects both balances on the final tiles', () => {
  const s = deal(7)
  assert.deepEqual(s.money, [4, 1])
  assert.deepEqual(s.score, [2, 3])
  for (const rival of ['0', '1']) {
    const copy = structuredClone(s)
    assert.ok(play(copy, 1, rival))
    const action = bot(copy, 0, 'expert')
    assert.equal(action, '2')
    assert.ok(play(copy, 0, action))
    assert.deepEqual(copy.score, [7, 3])
    assert.ok(play(copy, 0, bot(copy, 0, 'expert')))
    assert.ok(play(copy, 1, String(copy.money[1])))
    assert.equal(copy.winner, 0)
    assert.deepEqual(copy.score, [8, 3])
  }
})

test('Guild Marks sees past ties but cannot distinguish two unseen tile orders', () => {
  const a = deal(6),
    b = structuredClone(a)
  b.lots.splice(-2, 2, 8, 2)
  assert.deepEqual(view(a, 0), view(b, 0))
  const original = JSON.stringify(a)
  for (const u of [0.03, 0.29, 0.51, 0.74, 0.98]) {
    const choice = atRoll(u, () => bot(a, 0, 'expert'))
    assert.equal(
      choice,
      atRoll(u, () => bot(b, 0, 'expert')),
    )
    assert.ok(view(a, 0).actions.some((move) => move.id === choice))
  }
  assert.equal(JSON.stringify(a), original)
  // Old saves without a complete set of remembered tie markers still play.
  delete b.recalled
  assert.ok(play(b, 0, bot(b, 0, 'expert')))
})
test('Guild Marks saves the last unopposed coin for the line that turns a loss into a win', () => {
  const s = start('bingo')
  s.lots = [0, 1, 3, 4, 6, 7, 5, 8, 2]
  for (const [a, b] of [
    [5, 1],
    [5, 1],
    [1, 3],
    [1, 3],
    [1, 3],
    [1, 4],
    [1, 1],
  ]) {
    assert.ok(play(s, 0, String(a)))
    assert.ok(play(s, 1, String(b)))
  }
  assert.deepEqual(s.score, [2, 4])
  assert.deepEqual(s.money, [1, 0])
  const rushed = structuredClone(s)
  for (const bid of ['1', '0']) {
    assert.ok(play(rushed, 0, bid))
    assert.ok(play(rushed, 1, '0'))
  }
  assert.equal(rushed.winner, 1)
  for (const bid of ['0', '1']) {
    const action = bot(s, 0, 'expert')
    assert.equal(action, bid)
    assert.ok(play(s, 0, action))
    assert.ok(play(s, 1, '0'))
  }
  assert.equal(s.winner, 0)
  assert.deepEqual(s.score, [7, 4])
})
