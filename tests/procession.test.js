import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { start, play, bot, view } from '../server/games.js'
import { procession, firstRisk, maxRisk } from '../server/procession.js'
import { atRoll, withRandom } from './fixtures.js'

const report = JSON.parse(readFileSync(new URL('../docs/checks/procession.json', import.meta.url)))
test('The costs of reading a streak are bounded from the start and from each later position', () => {
  const { earlier, current } = report
  assert.equal(report.nodes, 139480)
  assert.equal(current.visited, 57921)
  assert.equal(current.start, firstRisk)
  assert.equal(current.cap, maxRisk)
  assert(current.worstTurn <= maxRisk + 1e-8)
  assert(current.biggestLoss <= maxRisk + 1e-8)
  assert(current.low >= 0.5 - firstRisk - 1e-8)
  assert(earlier.low < 0.33)
  for (const side of [earlier, current]) {
    const { fewer, ties, more, worst, best } = side.orders
    assert.equal(fewer + ties + more, 40320)
    assert(worst[0].points >= side.low - 1e-8)
    assert(best.at(-1).points <= side.high + 1e-8)
  }
  assert.equal(current.orders.ties, 38880)
  const factorial = (n) => (n < 2 ? 1 : n * factorial(n - 1))
  let count = 0,
    sum = 0
  for (const [prefix, value] of Object.entries(current.firstBreak)) {
    const ways = factorial(8 - prefix.length)
    count += ways
    sum += ways * value
  }
  assert.equal(count, 40320)
  assert(Math.abs(sum / count - 0.5) < 1e-8)
  assert(current.orders.markers[0].points > 0.94)
  assert(current.orders.markers[1].points > 0.95)
})

test('The Expert stops reading the moment the streak breaks and consumes only its usual single draw', () => {
  const s = start('stairs')
  for (let j = 0; j < 8; j++) {
    for (const seat of [0, 1]) {
      let count = 0
      const choice = withRandom(
        () => {
          count++
          return 0.32
        },
        () => bot(s, seat, 'expert'),
      )
      assert(view(s, seat).actions.some((a) => a.id === choice))
      assert.equal(count, j < 7 ? 1 : 0)
    }
    if (j === 4) {
      const p = procession(...s.hands, s.score[0] - s.score[1], [6, 7, 8, 2], [8, 7, 6, 3])
      assert.deepEqual(Array.from(p), [0.25, 0.25, 0.25, 0.25])
      const legacy = structuredClone(s)
      delete legacy.recalled
      for (const seat of [0, 1])
        assert(
          view(legacy, seat).actions.some(
            (a) => a.id === atRoll(0.41, () => bot(legacy, seat, 'expert')),
          ),
        )
    }
    assert(play(s, 0, '67821543'[j]))
    assert(play(s, 1, '87635214'[j]))
  }
})

test('An exchanged report still has its own decision before ordinary rank play', () => {
  for (const seat of [0, 1]) {
    const s = start('stairs')
    assert.equal(
      atRoll(0.48, () => bot(s, seat, 'expert')),
      '4',
    )
    s.prepared = []
    s.prepared[seat] = { game: 'stairs', name: 'Noor', facts: [6] }
    assert.equal(
      atRoll(0.48, () => bot(s, seat, 'expert')),
      '5',
    )
    assert(play(s, 1 - seat, '1'))
    assert.equal(
      atRoll(0.48, () => bot(s, seat, 'expert')),
      '5',
    )
    s.prepared[seat].facts = []
    assert.equal(
      atRoll(0.48, () => bot(s, seat, 'expert')),
      '4',
    )
  }
})
