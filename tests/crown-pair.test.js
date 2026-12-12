import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bot, start, play, view } from '../server/games.js'
import { crownPair } from '../public/crown-pair.js'
import { seeded, atRoll } from './fixtures.js'

const skills = ['relaxed', 'house', 'expert']
const moves = (s, i) => view(s, i).actions.map((a) => a.id)

test('An exposed +5 Crown and +4 Ash let the leader lock first without seeing any seals', () => {
  const s = start('crown', ['Juno', 'The Keeper', 'Silas'])
  s.pots = [3, 2, 4, -2, 1, 5, -4]
  for (const row of [
    [5, 6, 6],
    [7, 5, 3],
    [6, 7, 7],
    [1, 1, 1],
    [3, 3, 5],
  ])
    row.forEach((card, i) => assert(play(s, i, String(card))))
  assert.deepEqual(s.score, [2, 0, 1])
  const before = view(s, 0)
  assert.deepEqual(moves(s, 0), ['2', '4'])
  for (const a of moves(s, 1))
    for (const b of moves(s, 2)) {
      const hidden = structuredClone(s)
      assert(play(hidden, 1, a) && play(hidden, 2, b))
      assert.deepEqual(view(hidden, 0), before)
      const snapshot = structuredClone(hidden)
      for (const skill of skills)
        assert.equal(
          atRoll(0, () => bot(hidden, 0, skill)),
          '4',
        )
      assert.deepEqual(hidden, snapshot)
      assert(play(hidden, 0, '4'))
      hidden.names.forEach((_, i) => assert(play(hidden, i, moves(hidden, i)[0])))
      assert.equal(hidden.winner, 0)
    }
  const args = [s.score, 0, moves(s, 0), before.strip, s.recalled]
  // A restored match can carry a different strip against the same reveals.
  // Corrupting a returned suggestion cannot change the next decision either.
  const answer = crownPair(...args)
  answer.options[1].rank = 7
  assert.equal(bot(s, 0), '4')
  s.pots.splice(5, 2, -4, 5)
  assert.equal(bot(s, 0), '2')
  for (const edit of [
    (a) => a[0][1]++,
    (a) => a[2].pop(),
    (a) => (a[3][6].text = '?'),
    (a) => a[4].pop(),
    (a) => (a[4][1][0] = a[4][0][0]),
  ]) {
    const bad = structuredClone(args)
    edit(bad)
    assert.equal(crownPair(...bad), undefined)
  }
})

test('The public pair comparison agrees with actual finishes at every supported seat count', () => {
  seeded(28461, () => {
    let proven = 0,
      contested = 0
    for (let n = 2; n <= 8; n++) {
      const s = start(
        'crown',
        Array.from({ length: n }, (_, i) => 'Seat ' + i),
      )
      for (let round = 1; round <= 5; round++)
        for (let i = 0; i < n; i++) {
          const hand = moves(s, i)
          assert(play(s, i, hand[Math.floor(Math.random() * hand.length)]))
        }
      const hands = s.names.map((_, i) => moves(s, i))
      // Replay all legal endings. +2 is a sole win, +1 a shared lead,
      // -1 a last-place penalty. A full-table tie is neutral.
      const finishes = Array.from({ length: 1 << n }, (_, mask) => {
        const next = structuredClone(s)
        for (let r = 0; r < 2; r++)
          for (let i = 0; i < n; i++) assert(play(next, i, hands[i][r ^ ((mask >> i) & 1)]))
        assert(next.over)
        const low = Math.min(...next.score),
          high = Math.max(...next.score)
        return next.score.map((q, i) =>
          next.winner === i ? 2 : low === high ? 0 : q === high ? 1 : q === low ? -1 : 0,
        )
      })
      for (let i = 0; i < n; i++) {
        const swings = finishes.flatMap((r, m) =>
          m & (1 << i) ? [] : [r[i] - finishes[m | (1 << i)][i]],
        )
        const up = Math.max(...swings) > 0,
          down = Math.min(...swings) < 0
        const pair = crownPair(s.score, i, hands[i], view(s, i).strip, s.recalled)
        if (up === down) {
          contested += +up
          assert.equal(pair?.preferred ?? -1, -1)
          continue
        }
        proven++
        const side = up ? 0 : 1
        assert.equal(pair.preferred, side)
        assert.equal(pair.ways, swings.length)
        for (const [k, option] of pair.options.entries()) {
          const scores = finishes.flatMap((r, m) => (((m >> i) & 1) === k ? [r[i]] : []))
          assert.equal(option.top, scores.filter((q) => q > 0).length)
          assert.equal(option.wins, scores.filter((q) => q === 2).length)
          assert.equal(option.low, scores.filter((q) => q < 0).length)
        }
        for (const skill of skills) assert.equal(bot(s, i, skill), hands[i][side])
      }
    }
    assert(proven && contested)
  })
})
