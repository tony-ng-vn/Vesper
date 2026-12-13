import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bot, play, start, view } from '../server/games.js'
import { crownMix } from '../server/bots-duels.js'
import { mixture } from '../server/bots-mix.js'

test('Twenty One opening hand agrees with optimal opposing play at every reachable total', () => {
  // Utility is +1 for winning, -1 for losing and 0 for a tie.
  const average = (score) =>
    Array.from({ length: 10 }, (_, j) => score(j + 1)).reduce((a, b) => a + b, 0) / 10
  const s = start('twenty')
  const best = []
  for (let target = 21; target > 0; target--) {
    const reply = []
    function chase(points) {
      if (points > 21) return 1
      if (points > target) return -1
      if (reply[points] != null) return reply[points]
      const draw = average((card) => chase(points + card))
      return (reply[points] = points === target ? Math.min(0, draw) : draw)
    }
    const stand = chase(0)
    const draw = average((card) => (target + card > 21 ? -1 : best[target + card]))
    best[target] = Math.max(stand, draw)
    if (target === 21) continue // The rules bank 21 automatically.
    s.pot = target
    s.rolls = target <= 10 ? [target] : [10, target - 10]
    for (const level of ['house', 'expert'])
      assert.equal(bot(s, 0, level), stand >= draw ? 'bank' : 'roll', 'Standing on ' + target)
  }
})

test('House opening in The Last Draw matches the full continuation tree for every safe hand', () => {
  const s = start('draw')
  const deck = [1, 2, 3, 4, 5, 6, 7, 8]
  const best = []
  // Larger masks cover all possible successor hands. Three voids each contribute zero.
  for (let held = 255; held > 0; held--) {
    s.rolls = deck.filter((_, k) => held & (1 << k))
    s.pot = s.rolls.reduce((a, b) => a + b, 0)
    let sum = 0
    for (let j = 0; j < deck.length; j++) if (!(held & (1 << j))) sum += best[held | (1 << j)]
    const draw = sum / (11 - s.rolls.length)
    best[held] = Math.max(s.pot, draw)
    assert.equal(bot(s, 0, 'house'), draw > s.pot ? 'roll' : 'bank', s.rolls.join(', '))
  }
})

test('The Last Fence chooses an optimal continuation, including double closures and extra turns', () => {
  // Solve small endgames through real legal transitions, independent of the bot's bit operations.
  let doubles = 0
  function outcome(s, id, seat) {
    const next = structuredClone(s)
    assert.ok(play(next, s.turn, id))
    if (next.score[s.turn] - s.score[s.turn] === 2) doubles++
    if (next.over) return next.score[seat] - next.score[1 - seat]
    const scores = view(next, next.turn).actions.map((a) => outcome(next, a.id, seat))
    return next.turn === seat ? Math.max(...scores) : Math.min(...scores)
  }
  for (const offset of [0, 3, 9, 13]) {
    const s = start('fence')
    for (let step = 0; step < 19; step++) {
      const actions = view(s, s.turn).actions
      assert.ok(play(s, s.turn, actions[(offset + step * 7) % actions.length].id))
    }
    const scores = view(s, s.turn).actions.map((a) => outcome(s, a.id, s.turn))
    for (const level of ['house', 'expert'])
      assert.equal(outcome(s, bot(s, s.turn, level), s.turn), Math.max(...scores))
  }
  assert.ok(doubles > 0)
})

test('Graph edge coordinates in one view cannot change a later view', () => {
  for (const id of ['mill', 'goats']) {
    const s = start(id)
    const lines = view(s, 0).lines
    const expected = structuredClone(lines)
    lines[0][0] = -1
    lines.pop()
    assert.deepEqual(view(s, 1).lines, expected)
    assert.deepEqual(view(start(id), 0).lines, expected)
  }
})

test('Crown final pair prices the last unspent ranks directly, including ash and ties', () => {
  const ranks = [1, 7]
  for (const rival of [
    [1, 7],
    [2, 7],
    [2, 4],
  ])
    for (const pots of [
      [2, -4],
      [-4, 2],
      [5, 2],
    ])
      for (const diff of [-3, 0, 3]) {
        const matrix = ranks.map((x, i) =>
          rival.map((y, j) => {
            const end =
              diff + Math.sign(x - y) * pots[0] + Math.sign(ranks[1 - i] - rival[1 - j]) * pots[1]
            return Math.sign(end) * 32 + end
          }),
        )
        assert.deepEqual(crownMix(ranks, rival, pots, diff, true), mixture(matrix, 144))
      }
})

test('Granary final turn scores the actual landing pit after wrapping around the board', () => {
  for (const seeds of [1, 11, 12, 13, 24, 25]) {
    const s = start('sow')
    s.round = 6
    s.harvestPick = 2
    s.turn = 1
    s.b = [seeds, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]
    function score(id) {
      const next = structuredClone(s)
      assert.ok(play(next, 1, id))
      assert.ok(next.over)
      return next.score[1]
    }
    const actual = view(s, 1).actions.map((a) => score(a.id))
    assert.equal(score(bot(s, 1, 'expert')), Math.max(...actual))
  }
})
