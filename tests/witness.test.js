import { test } from 'node:test'
import assert from 'node:assert/strict'
import { witness, reports } from '../public/witness.js'
import { bot, play, start, view } from '../server/games.js'
import { atRoll, seeded } from './fixtures.js'

test('False Witness brackets the six-round game against every legal best response', () => {
  // Obtain all 90 payoffs from actual deals. Each round swaps the roles.
  const gains = []
  for (let n = 1; n <= 9; n++) {
    gains[n] = []
    for (let j = n; j <= 9; j++) {
      gains[n][j] = ['trust', 'check'].map((choice) => {
        const s = start('claim')
        s.h[0] = [n]
        assert(play(s, 0, String(j)) && play(s, 1, choice))
        assert.equal(s.turn, 1)
        assert.equal(s.round, 2)
        const gain = s.score[0] - s.score[1]
        assert.equal(gain, choice === 'trust' ? j : j === n ? 8 : -6)
        return gain
      })
    }
  }
  const memo = new Map()
  function bracket(round, lead) {
    if (round === 7) return Array(2).fill((1 + Math.sign(lead)) / 2)
    const key = round + '/' + lead
    if (memo.has(key)) return memo.get(key)
    const plan = witness(round, lead)
    let lower = 1,
      upper = 0
    for (const challenged of [false, true]) {
      const trustPay = Array(10).fill(0),
        checkPay = trustPay.slice()
      let best = 0
      for (let n = 1; n <= 9; n++) {
        const row = reports(plan, n, challenged)
        assert(row.every((p, j) => p >= 0 && p <= 1 && (!p || j >= n)))
        assert(Math.abs(row.reduce((a, b) => a + b) - 1) < 1e-12)
        let high = 0
        for (let j = n; j <= 9; j++) {
          const [[a, b], [x, y]] = gains[n][j].map((g) => bracket(round + 1, -lead - g))
          const p = plan.trust[j]
          assert(p >= 0 && p <= 1)
          // The witness knows n. The challenger observes j alone and
          // must make one choice for all private numbers behind it.
          high = Math.max(high, p * (1 - a) + (1 - p) * (1 - x))
          trustPay[j] += row[j] * (1 - b)
          checkPay[j] += row[j] * (1 - y)
        }
        best += high / 9
      }
      lower = Math.min(
        lower,
        trustPay.reduce((sum, t, j) => sum + Math.min(t, checkPay[j]) / 9, 0),
      )
      upper = Math.max(upper, best)
    }
    assert(Math.abs(plan.value - lower) < 1e-12 && Math.abs(upper - lower) < 1e-12, key)
    memo.set(key, [lower, upper])
    return [lower, upper]
  }
  const [lo, hi] = bracket(1, 0)
  assert.equal(memo.size, 225)
  // Independent exact rational calculation in scripts/witness-proof.py.
  assert(lo > 0.5203802362732 && hi < 0.5203802362733)
  assert.equal(witness(0, 0), undefined)
  assert.equal(witness(1, 1), undefined)
})

test('Expert samples the solved opening using only its own number or the claimed value', () => {
  const plan = witness(1, 0)
  const s = start('claim')
  for (let n = 1; n <= 9; n++) {
    s.h[0] = [n]
    let startAt = 0
    for (let j = n; j <= 9; j++) {
      const p = plan.say[n][j]
      if (p)
        assert.equal(
          atRoll(startAt + p / 2, () => bot(s, 0, 'expert')),
          String(j),
        )
      startAt += p
      const t = structuredClone(s)
      assert(play(t, 0, String(j)))
      for (const q of [0, 0.55, 0.72, 0.95])
        assert.equal(
          atRoll(q, () => bot(t, 1, 'expert')),
          q < plan.trust[j] ? 'trust' : 'check',
        )
    }
  }
  assert.deepEqual(
    plan.say[2].flatMap((p, j) => (p ? [j] : [])),
    [3, 4, 5, 6, 7],
  )
})

test('An honest eight makes Trust and Check indistinguishable, including on legacy saves', () => {
  const [trust, check] = ['trust', 'check'].map((reply) =>
    seeded(3828, () => {
      const s = start('claim')
      s.h[0] = [8]
      assert(play(s, 0, '8') && play(s, 1, reply))
      s.h[1] = [2]
      assert(play(s, 1, '2') && play(s, 0, 'trust'))
      s.h[0] = [2]
      return s
    }),
  )
  assert.deepEqual(view(trust, 0), view(check, 0))
  assert.deepEqual(trust.recalled, check.recalled)
  assert.equal(check.recalled[0][3], null)
  trust.recalled[0][3] = false
  check.recalled[0][3] = true
  for (const skill of ['relaxed', 'house', 'expert'])
    for (const q of [0.01, 0.23, 0.82]) {
      const choose = (s) => atRoll(q, () => bot(s, 0, skill))
      assert.equal(choose(trust), choose(check))
    }
})
