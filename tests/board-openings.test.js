import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start, view, play, bot } from '../server/games.js'
import { transform, responses, continueBoard } from '../scripts/board-openings.js'
import { atRoll } from './fixtures.js'

test('The four Expert goat openings are legal and none offers an immediate capture', () => {
  const s = start('goats')
  const openings = [0, 0.25, 0.5, 0.75].map((x) => +atRoll(x, () => bot(s, 0, 'expert')))
  assert.deepEqual(new Set(openings), new Set([2, 10, 14, 22]))
  for (const open of openings) {
    const replies = responses('goats', open)
    assert.equal(replies.length, 12)
    for (const prefix of replies) {
      const next = structuredClone(s)
      for (const k of prefix) assert(play(next, next.turn, String(k)))
      assert.deepEqual(next.score, [1, 0])
      assert.equal(next.turn, 0)
    }
  }
})

test('Every rotated first-response pair remains legal on both boards', () => {
  for (const [id, reps] of [
    ['goats', [1, 2, 6, 7, 12]],
    ['mill', [0, 3, 8, 10, 16, 17]],
  ]) {
    const s = start(id)
    const covered = new Set()
    for (const k of reps)
      for (let r = 0; r < 8; r++) {
        const [opening] = transform(id, [k], r)
        covered.add(opening)
        const actual = responses(id, opening)
          .map((seq) => seq.join(','))
          .sort()
        const rotated = responses(id, k)
          .map((seq) => transform(id, seq, r).join(','))
          .sort()
        assert.deepEqual(actual, rotated)
      }
    assert.deepEqual(covered, new Set(view(s, 0).actions.map((a) => Number(a.id))))
  }
})

test('A forced legal reply can be repeated against the same continuation streams', () => {
  for (const [id, prefix] of [
    ['goats', [2, 0, 5]],
    ['mill', [0, 3]],
  ]) {
    const before = Math.random
    const run = () => continueBoard(id, prefix, 'expert', 7073, 6)
    assert.equal(run(), run())
    assert.equal(Math.random, before)
  }
})
