import { test } from 'node:test'
import assert from 'node:assert/strict'
import { card, start } from '../server/games.js'
import { beginRecord, completeRecord, decisions, recordMove } from '../server/records.js'
import { cardNumber, seatResult } from '../public/scoring.js'
import { cellName } from '../public/patterns.js'
import { classicStars } from './fixtures.js'

test('All 52 engine labels round-trip through the bot and coach card reader', () => {
  const labels = Array.from({ length: 52 }, (_, i) => card(i))
  assert.equal(new Set(labels).size, 52)
  for (const [i, expected] of [
    [0, 'A♠'],
    [22, 'T♥'],
    [36, 'J♣'],
    [51, 'K♦'],
  ])
    assert.equal(labels[i], expected)
  assert.deepEqual(
    labels.map(cardNumber),
    labels.map((_, i) => i),
  )
})

function table(game, n = 2, setup) {
  const ids = ['North', 'East', 'West'].slice(0, n)
  const users = Object.fromEntries(ids.map((id) => [id, { training: true }]))
  const m = { ids, human: true, s: start(game, ids) }
  setup?.(m.s)
  m.record = beginRecord(m, users)
  return {
    play(seat, id) {
      assert.ok(recordMove(m, seat, String(id), 'human'))
      return m.record.events.at(-1)
    },
    checkResults(expected) {
      assert.ok(m.s.over)
      const review = completeRecord('game', m, users)
      const moves = [...decisions(review)]
      assert.equal(moves.length, m.record.events.length)
      for (const { seat, result } of moves) {
        assert.equal(result, expected[seat])
        assert.equal(seatResult(m.s.winner, seat, review.header.coop), result)
      }
    },
  }
}

test('Grid labels agree with play logs and reviews across row boundaries', () => {
  const game = table('five')
  for (const [seat, id, name] of [
    [0, 10, 'K1'],
    [1, 11, 'A2'],
    [0, 120, 'K11'],
  ]) {
    const move = game.play(seat, id)
    assert.equal(cellName(id, 11), name)
    assert.equal(move.id, String(id))
    assert.equal(move.label, name)
    assert.ok(move.after.note.endsWith(' played ' + name))
  }
  const pair = table('pairs')
  pair.play(0, 3)
  assert.match(pair.play(0, 4).after.note, /^D1 .+  ·  A2 .+/)
})

test('A tied Crown game and a third-seat win carry through every decision', () => {
  for (const tied of [true, false]) {
    const game = table('crown', 3)
    for (let rank = 1; rank <= 7; rank++) {
      game.play(0, rank)
      game.play(1, rank)
      // The first crown always pays three. The other two seats always tie.
      game.play(2, tied ? rank : 8 - rank)
    }
    game.checkResults(tied ? ['draw', 'draw', 'draw'] : ['loss', 'loss', 'win'])
  }
})

test('Both partners share a completed or trapped Constellation outcome', () => {
  for (const win of [true, false]) {
    const game = table('constellation', 2, classicStars)
    for (const cell of [1, 2, 3, 4, 9, 14, 19]) game.play(0, cell)
    for (const cell of win ? [10, 15, 20, 21, 22, 23, 24] : [10, 11, 6, 7, 12, 13, 8])
      game.play(1, cell)
    game.checkResults(win ? ['win', 'win'] : ['loss', 'loss'])
  }
})
