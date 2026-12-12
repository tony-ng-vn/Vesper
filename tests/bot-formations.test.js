import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, view, bot, play } from '../server/games.js'

// A reachable 8 vs 3 endgame. The flying side has moved its stones,
// so checking the last twelve exact boards misses the recurring pattern.
test('Morris changes formation when a flying rival keeps moving the same threat', () => {
  const prior = '......1.........01...0.1.111..0.....1.0.0....1...'
  const s = Object.assign(start('mill'), {
    b: [-1, -1, 1, 1, 1, -1, -1, -1, -1, -1, -1, 1, -1, 0, 1, -1, -1, 1, -1, 1, -1, 0, 0, 1],
    reserve: [0, 0],
    round: 40,
    turn: 1,
    score: [3, 8],
    recalled: [[0, 21, 22, prior]],
  })
  const stones = (state) =>
    view(state, 1)
      .cells.map((c) => (c.text === '●' ? '1' : '.'))
      .join('')
  // G7 to D7 restores the old shape and invites another pass through the loop.
  const repeat = structuredClone(s)
  assert.ok(play(repeat, 1, '48'))
  assert.ok(play(repeat, 1, '45'))
  assert.equal(stones(repeat), prior.replaceAll('0', '.'))
  const random = Math.random
  try {
    Math.random = () => 0.5
    assert.ok(play(s, 1, bot(s, 1, 'expert')))
    assert.ok(play(s, 1, bot(s, 1, 'expert')))
    assert.notEqual(stones(s), stones(repeat))
  } finally {
    Math.random = random
  }
})
