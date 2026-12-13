import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crownPlace } from '../public/programme.js'
import { start, view, play } from '../server/games.js'
import { payoff, rankAt, replayPool, reply } from '../scripts/crown-reply.js'
import { stream } from '../scripts/bot-tools.js'

const rows = (plans) => plans.map((plan) => [...plan].map(Number))
const plans = rows(['1256347', '2156473', '1234567', '4356712', '7312456', '3654217'])

test('Every matching exposed bid multiplies the weight of a public allocation', () => {
  const pool = replayPool(rows(['1234567', '1342567', '2154367']))
  const seen = [1, 2, 0, 0, 0, 0, 0]
  for (const [b, total, expected] of [
    [0, 3, { 3: 1, 4: 1, 5: 1 }],
    [2, 13, { 3: 9, 4: 3, 5: 1 }],
  ]) {
    const draw = pool(seen, b)
    const counts = {}
    for (let i = 0; i < total; i++) {
      const bid = rankAt(draw((i + 0.5) / total), 2)
      counts[bid] = (counts[bid] || 0) + 1
    }
    assert.deepEqual(counts, expected)
  }
})

test('Repairs preserve every hand and the control ignores which prize took each spent rank', () => {
  const forecast = replayPool(plans)
  const rng = stream(41)
  for (let m = 0; m < 128; m++) {
    const observed = plans[3].map((r, i) => (m & (1 << i) ? r : 0))
    const spent = observed.filter(Boolean)
    const reversed = observed.map((r) => r && spent.pop())
    for (const b of [0, 5]) {
      const one = forecast(observed, b)
      const two = forecast(reversed, b)
      for (let n = 0; n < 9; n++) {
        const u = rng(),
          a = one(u),
          c = two(u)
        const ranks = observed.map((r, i) => {
          if (r) assert.equal(rankAt(a, i), r)
          else if (!b) assert.equal(rankAt(a, i), rankAt(c, i))
          return rankAt(a, i)
        })
        assert.equal(ranks.sort().join(''), '1234567')
      }
    }
  }
})

test('The allocation estimate pays the actual opening pieces plus a bonus for sole first', () => {
  for (let a = 0; a <= 21; a++)
    for (let b = 0; b <= 21 - a; b++)
      for (let c = 0; c <= 21 - a - b; c++)
        for (let d = 0; d <= 21 - a - b - c; d++) {
          const scores = [a, b, c, d]
          const packed = a + (b << 6) + (c << 12) + (d << 18)
          for (let i = 0; i < 4; i++) {
            const pieces = crownPlace(scores, i)
            assert.equal(payoff(packed, i), pieces + (pieces === 6 ? 0.4 : 0))
          }
        }
})

test('Two burned prizes can distinguish rivals with identical remaining cards', () => {
  const choose = reply(replayPool(plans), stream(311))
  function replay(a, b) {
    const s = start('crown', ['A', 'B', 'C', 'D'])
    s.pots = [3, -4, 4, 5, 1, -2, 2]
    for (const bids of [
      [1, a, a, a],
      [7, b, b, b],
    ])
      for (const [i, bid] of bids.entries()) assert(play(s, i, String(bid)))
    assert.deepEqual(s.score, [0, 0, 0, 0])
    function decide(bonus) {
      const action = choose(view(s, 0), s.recalled, bonus, stream(1))
      assert(view(s, 0).hand.includes(action))
      return action
    }
    const control = decide(0),
      tracking = decide(5)
    assert(play(s, 1, '7'))
    s.names[1] = 'Different public name'
    assert.equal(decide(0), control)
    assert.equal(decide(5), tracking)
    return [control, tracking]
  }
  assert.deepEqual(replay(2, 6), ['6', '6'])
  assert.deepEqual(replay(6, 2), ['6', '5'])
})
