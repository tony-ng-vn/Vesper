import test from 'node:test'
import assert from 'node:assert/strict'
import { hands, duel, match, table, counter } from '../scripts/doubt-game.js'
import { evolve, bid, compile } from '../scripts/doubt-evolve.js'
import { run, flat, oneHot, exploit, count, house, experts } from '../scripts/doubt-model.js'
import { readFileSync } from 'node:fs'
import { seeded } from './fixtures.js'
import { decide } from '../server/bots.js'
import { play, start, view } from '../server/games.js'

test('The weighted dice laboratory agrees with two exact binomials and a known counter', () => {
  assert.equal(hands.length, 56)
  assert.equal(
    hands.reduce((t, h) => t + h.ways, 0),
    216,
  )
  const one = table((_, last) => (last ? 0 : 1))
  const two = table((_, last) => (last ? 0 : 7))
  // A challenge to two ones fails if there are at least two ones.
  // Challenging a single one succeeds only when all six dice miss.
  assert.deepEqual(duel(two, one), match((6 ** 6 - 5 ** 6 - 6 * 5 ** 5) / 6 ** 6, 5 ** 6 / 6 ** 6))
  // Bid any supported face. A hand of 1,1,1 can raise 1×1 to 2×1.
  assert.equal(counter(one).score, 1)
  assert.throws(() => table(() => 0), /illegal/)
})

test('Two generated policies agree with every distinct deal in the engine, in both seats', () => {
  const study = evolve(27395, 8, 3)
  const [a, b] = [study.archive[0], study.archive.at(-1)]
  const left = flat(oneHot(compile(a))),
    right = flat(oneHot(compile(b)))
  assert(Math.abs(exploit(left).score - counter(compile(a)).score) < 1e-12)
  const predicted = duel(compile(a), compile(b))
  assert(Math.abs(predicted.score - run(left, right).score) < 1e-12)
  const wins = [0, 0]
  for (const first of [0, 1])
    for (const h of hands)
      for (const k of hands) {
        const s = start('doubt')
        s.h = first ? [k.dice, h.dice] : [h.dice, k.dice]
        while (s.round === 1) {
          const v = view(s, s.turn)
          const count = Array(7).fill(0)
          for (const d of v.strip) count[d.text]++
          const last = 36 - v.actions.filter((a) => a.id !== 'check').length
          const action = bid(s.turn ^ first ? b : a, count, last)
          assert(play(s, s.turn, String(action || 'check')))
        }
        wins[first] += s.score[first] * h.ways * k.ways
      }
  assert.deepEqual(predicted, match(wins[0] / 46656, wins[1] / 46656))
  for (let i = 0; i < study.matrix.length; i++)
    for (let j = 0; j < i; j++) assert.equal(study.matrix[i][j] + study.matrix[j][i], 1)
})

test('Test all 36 openings against 216 opposing rolls in the archived rivalry', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('../docs/checks/bluff-lab.json', import.meta.url), 'utf8'),
  )
  const [a, b] = fixture.training.results.map((r) => r.archive[r.champion])
  assert.equal(bid(b, [0, 1, 1, 1, 0, 0, 0], 0), 6)
  function replay(hand, ranks) {
    const wins = Array(37).fill(0)
    for (let x = 1; x <= 6; x++)
      for (let y = 1; y <= 6; y++)
        for (let z = 1; z <= 6; z++) {
          for (const r of ranks) {
            const s = start('doubt')
            s.h = [hand, [x, y, z]]
            assert(play(s, 0, String(r)))
            const moves = [r]
            while (s.round === 1) {
              const v = view(s, s.turn)
              const count = Array(7).fill(0)
              for (const d of v.strip) count[d.text]++
              const last = 36 - v.actions.filter((a) => a.id !== 'check').length
              const action = bid(s.turn ? a : b, count, last)
              moves.push(action)
              assert(play(s, s.turn, String(action || 'check')))
            }
            wins[r] += s.score[0]
            if (hand[0] === 1 && r <= 6 && x === 1 && y === 6 && z === 6)
              assert.deepEqual(moves, [r, r === 6 ? 18 : 12, 0])
          }
        }
    return wins
  }
  const wins = replay(
    [1, 2, 3],
    Array.from({ length: 36 }, (_, i) => i + 1),
  )
  assert.deepEqual(wins.slice(1, 7), [90, 90, 90, 174, 174, 174])
  assert.equal(Math.max(...wins), 174)
  const reverse = replay([4, 5, 6], [1, 6])
  assert.equal(bid(b, [0, 0, 0, 0, 1, 1, 1], 0), 6)
  assert.equal(reverse[6], 36)
  assert.equal(reverse[1], 120)
})

test('The reference House law covers actual neutral resident choices for every last bid', () => {
  seeded(951, () => {
    for (const [i, hand] of hands.entries())
      for (let last = 0; last <= 36; last++) {
        const s = start('doubt', last ? ['Ivory', 'Sol'] : ['Sol', 'Ivory'])
        if (last) assert(play(s, 0, String(last)))
        s.h[s.turn] = hand.dice
        const shown = view(s, s.turn)
        const offset = (i * count + last) * 37
        for (const law of [house, experts]) {
          const row = law.subarray(offset, offset + 37)
          assert(Math.abs(row.reduce((a, b) => a + b) - 1) < 1e-10)
        }
        for (let draw = 0; draw < 3; draw++) {
          const choice = decide(shown, 'house', s.recalled)
          assert(house[offset + (choice === 'check' ? 0 : Number(choice))] > 0)
        }
      }
  })
})
