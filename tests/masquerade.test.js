import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkSeals, guaranteed, solveMasquerade, historicalCounter } from '../scripts/masquerade.js'
import { forecastPolicy, sealWeights, guardedSeal } from '../server/bots-veil.js'
import { start, play, view, bot } from '../server/games.js'
import { beginRecord, recordMove } from '../server/records.js'
import { coach } from '../public/coach.js'
import { atRoll } from './fixtures.js'

const close = (x, y) => assert(Math.abs(x - y) < 1e-9, x + ' vs ' + y)

test('Both lock orders give the same 54 payoffs and publish only after both choose', () => {
  assert.equal(checkSeals(), 108)
})

test('A credible declaration can be a weak pure guess early and essential late', () => {
  const gain = { 3: 3, 2: 2, '-1': -1, '-2': -2 }
  const balanced = forecastPolicy(0.46, gain)
  close(balanced.value, 0)
  close(balanced.spy[0], 1 / 3)
  close(forecastPolicy(0.5, gain).value, 0)
  close(forecastPolicy(0.75, gain).value, 1)
  const { first, root, states, solve } = solveMasquerade()
  assert.equal(states, 77)
  close(first, 0.48443339203696756)
  close(root.spy[0], 0.3505893550688679)
  close(solve(6, 0).spy[0], 1)
  close(solve(6, 0).value, 0.46 - 0.54)
  close(guaranteed(3, 0), first)
  close(guaranteed(3, 1), 1 - first)
  close(guaranteed(1, 0), 0.4544361787425651)
  close(guaranteed(2, 1), 0.49264317441952027)
})

test('An independent integer recursion recovers the no-signal value', () => {
  const { first, solve } = solveMasquerade([1 / 3, 1 / 3])
  // Symmetrize the Spy. An informed Keeper can predict the seal or
  // predict another symbol. Both affect exactly one of three guesses.
  function neutral(round, d) {
    if (round === 7) return Math.sign(d)
    const after = (x) => -neutral(round + 1, -d - x)
    return after(-1) + Math.min(after(2) + after(-1), after(3) + after(-2))
  }
  close(first, (1 - neutral(1, 0) / 3 ** 6) / 2)
  for (let round = 1; round <= 6; round++)
    for (let score = -8; score <= 8; score++) {
      const { spy, keeper } = solve(round, score)
      close(spy[0], 1 / 3)
      for (const row of [spy, ...keeper]) {
        close(
          row.reduce((a, b) => a + b),
          1,
        )
        assert(row.every((p) => p >= 0 && p <= 1))
      }
    }
})

test('A lost point can still earn room for a stronger read of the same next position', () => {
  const step = guardedSeal(3, 1, 0, 1, [0, 0, 0], 0)
  close(step.remaining(0, 1), 0)
  const risk = step.remaining(1, 1)
  close(risk, 0.011668672694800333)
  const next = guardedSeal(3, 2, 1, 1, [0, 0, 0], risk)
  const fixed = guardedSeal(3, 2, 1, 1, [0, 0, 0], 0)
  close(next.floor + risk, fixed.floor)
  function after(forecast) {
    const s = start('veil', ['Sun', 'Moon'])
    s.botSeats = [true, true]
    s.declaration = 0
    s.seal = 1
    assert(play(s, 0, String(forecast)))
    assert(play(s, 1, '2'))
    assert.deepEqual(s.score, [1, 0])
    s.declaration = 0
    s.seal = 0
    return JSON.parse(JSON.stringify(s))
  }
  const a = after(0),
    b = after(1)
  close(sealWeights(view(a, 1), a.recalled)[0], 0.5232743421791917)
  close(sealWeights(view(b, 1), b.recalled)[0], 0.7615190838920792)
  assert.equal(
    atRoll(0.65, () => bot(a, 1, 'expert')),
    '1',
  )
  assert.equal(
    atRoll(0.65, () => bot(b, 1, 'expert')),
    '0',
  )
  // Older saves know the lock pair but cannot reconstruct the signal.
  b.recalled[0].length = 2
  close(sealWeights(view(b, 1), b.recalled)[0], 0.5232743421791917)
})

test('The Spy never conditions on a secret seal or a pending choice', () => {
  for (const visible of [false, true]) {
    const s = start('veil')
    s.declaration = 2
    s.botSeats = [visible, true]
    const before = sealWeights(view(s, 1))
    if (!visible) close(before[0], 1 / 3)
    for (const t of [0, 1, 2])
      for (const move of [0, 1, 2]) {
        const game = structuredClone(s)
        game.seal = t
        assert(play(game, 0, String(move)))
        assert.deepEqual(sealWeights(view(game, 1)), before)
        assert(play(game, 1, '0'))
        assert.deepEqual(game.recalled[0], [move, 0, visible ? 2 : -1, t])
      }
  }
})

test('A counter to the original Expert uses only a legal Spy observation', () => {
  const rival = historicalCounter(3, 0)
  close(rival.points, 0.39737687548897527)
  const s = start('veil')
  s.botSeats = [true, true]
  const action = rival.act(view(s, 1), [])
  assert(view(s, 1).actions.some((a) => a.id === action))
  s.seal = (s.seal + 1) % 3
  assert.equal(rival.act(view(s, 1), []), action)
})

test('Last-round advice respects the role, current score and origin of the claim', () => {
  function review(lead, signal) {
    const s = start('veil')
    s.round = 6
    s.seal = 1
    s.score = [4 + lead, 4]
    s.declaration = 0
    s.botSeats = [true, signal]
    const m = { s, ids: ['left', 'right'] }
    m.record = beginRecord(m, { left: {}, right: {} })
    assert(recordMove(m, 0, '1', 'human'))
    assert(recordMove(m, 1, '0', 'human'))
    return m.record.events.map((e, seat) => coach({ ...m.record, seat }, e))
  }
  assert.match(review(0, true)[0], /Any hit.*Sun.*46.*27/)
  assert(!review(0, false)[0].includes('46'))
  assert.match(review(-2, false)[1], /true seal.*loss into a draw/)
  assert.match(review(2, false)[0], /Two ahead/)
})
