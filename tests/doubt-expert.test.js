import test from 'node:test'
import assert from 'node:assert/strict'
import { raisePolicy } from '../server/bots-doubt.js'
import { bot, start, view, play } from '../server/games.js'
import { atRoll } from './fixtures.js'

test('Every Liar’s Dice weight supports a legal action and respects conclusive evidence', () => {
  let rows = 0,
    mixed = 0
  for (let a = 1; a <= 6; a++)
    for (let b = a; b <= 6; b++)
      for (let c = b; c <= 6; c++) {
        const dice = [a, b, c]
        for (let last = 0; last <= 36; last++)
          for (const prev of [undefined, ...(last ? [0] : []), ...(last >= 7 ? [last - 6] : [])]) {
            const row = raisePolicy(dice, last, prev)
            assert.equal(row.length, 37)
            assert(row.some(Boolean))
            assert(last || !row[0])
            for (let j = 1; j <= last; j++) assert(!row[j])
            const need = Math.ceil(last / 6) - dice.filter((x) => x === ((last - 1) % 6) + 1).length
            if (need <= 0) assert(!row[0])
            if (need > 3) assert(!row.subarray(1).some(Boolean))
            if (row.filter(Boolean).length > 1) mixed++
            rows++
          }
      }
  assert.equal(rows, 56 * 103)
  assert(mixed > 100)
})

test('A raise remembers one public rank through a save, then clears it on challenge', () => {
  const s = start('doubt')
  s.h = [
    [1, 2, 3],
    [1, 4, 6],
  ]
  assert(play(s, 0, '1'))
  assert.deepEqual(s.recalled, [0])
  assert(play(s, 1, '7'))
  assert.deepEqual(s.recalled, [1])
  const saved = JSON.stringify(s)
  for (const q of [0, 0.14, 0.5, 0.95]) {
    const choice = (t) => atRoll(q, () => bot(t, 0, 'expert'))
    for (const rival of [
      [1, 1, 1],
      [3, 6, 2],
      [6, 6, 6],
    ]) {
      const copy = JSON.parse(saved)
      copy.h[1] = rival
      assert.equal(JSON.stringify(view(copy, 0)), JSON.stringify(view(s, 0)))
      assert.equal(choice(copy), choice(s))
    }
  }
  assert(play(s, 0, 'check'))
  assert.deepEqual(s.recalled, [])
  assert.equal(s.round, 2)
})

test('Rank order within the same roll is irrelevant and a missing old bid is legal', () => {
  const s = start('doubt')
  s.h[1] = [4, 5, 1]
  assert(play(s, 0, '9'))
  const pick = (t) => atRoll(0.47, () => bot(t, 1, 'expert'))
  const before = pick(s)
  s.h[1].reverse()
  assert.equal(pick(s), before)
  delete s.recalled
  assert(play(s, 1, pick(s)))
})

test('The same two ones can open the round, echo my face, or change face', () => {
  function response(bids) {
    const s = start('doubt')
    const actor = bids.length % 2
    s.h[actor] = [1, 2, 3]
    for (const bid of bids) assert(play(s, s.turn, String(bid)))
    assert.equal(view(s, actor).recalled, undefined)
    return atRoll(0.01, () => bot(s, actor, 'expert'))
  }
  assert.equal(response([7]), 'check')
  assert.equal(response([1, 7]), '9')
  assert.equal(response([2, 7]), '13')
})
