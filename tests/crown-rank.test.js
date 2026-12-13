import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crownRank, leader } from '../public/scoring.js'
import { start } from '../server/games.js'
import {
  beginRecord,
  completeRecord,
  creditGame,
  decisions,
  playerRecord,
  recordMove,
} from '../server/records.js'
import { createSeason, resolveStage, stage } from '../server/survival.js'

test('Crown places count every seat ahead, including ties, at every group size', () => {
  // Each gap in the sorted scores either separates two places or joins a tie.
  // Rotate every pattern so each seat takes every possible place.
  for (let n = 3; n <= 8; n++) {
    for (let gaps = 0; gaps < 2 ** (n - 1); gaps++) {
      const order = [10]
      for (let i = 0; i < n - 1; i++) order.push(order[i] - ((gaps >> i) & 1))
      for (let k = 0; k < n; k++) {
        const score = Object.freeze([...order.slice(k), ...order.slice(0, k)])
        const winner = leader(score)
        for (const [seat, points] of score.entries()) {
          const { rank, tied } = crownRank(score, seat)
          assert.equal(rank, order.indexOf(points) + 1)
          assert.equal(tied, order.lastIndexOf(points) !== rank - 1)
          assert.equal(rank === 1 && !tied, seat === winner)
        }
      }
    }
  }
  assert.equal(crownRank([1, 2, 2, 10], 1).label, 'Tied for second')
  assert.equal(crownRank([1, 2, 2, 10], 3).label, 'First place')
  assert.equal(crownRank([0, 0, 0], 2).label, 'Tied for first')
})

test('A duel, a missing seat or an incomplete score has no Crown group place', () => {
  for (const score of [null, [4, 4], Array(9).fill(0), [4, , 2], [4, '5', 2], [4, NaN, 2], [4, -1, 2]])
    assert.equal(crownRank(score, 0), undefined)
  for (const seat of [undefined, -1, 0.5, '0', 3]) assert.equal(crownRank([4, 5, 2], seat), undefined)
})

test('A fourth-place guest keeps the table draw and earns zero pieces in The Twelve', () => {
  const hands = ['1234567', '4715623', '4523176', '2416573']
  const players = Array.from({ length: 12 }, (_, k) => ({ id: 'p' + k, name: 'Guest ' + k }))
  const season = createSeason(players, { format: 'twelve', edition: 3 })
  const { game, pairs } = stage(season)
  const ids = pairs[0]
  const users = Object.fromEntries(ids.map((id) => [id, { training: true }]))
  const m = { ids, season: 'test', s: start(game, ids) }
  m.s.pots = [3, 1, -4, 5, 2, -2, 4]
  m.record = beginRecord(m, users)
  for (let i = 0; i < 7; i++)
    hands.forEach((hand, seat) => assert.ok(recordMove(m, seat, hand[i], 'human')))
  assert.ok(m.s.over)
  const row = completeRecord('opening', m, users)
  const { score, winner } = row.header
  assert.deepEqual(score, [4, 5, 0, 5])
  assert.equal(winner, -1)
  const labels = ['Third place', 'Tied for first', 'Fourth place', 'Tied for first']
  for (const [seat, id] of ids.entries()) {
    const review = playerRecord(row, id)
    assert.equal(crownRank(review.score, review.seat).label, labels[seat])
    assert.equal(review.winner, -1)
    creditGame(users[id], row, seat, m.record)
    const { wins, draws, losses } = users[id].ledger.crown
    assert.deepEqual([wins, draws, losses], [0, 1, 0])
  }
  assert.deepEqual(
    [...decisions(row)].map((move) => move.result),
    Array(28).fill('draw'),
  )
  resolveStage(
    season,
    pairs.map((ids) => ({ ids, winner, score })),
  )
  const group = season.members.slice(0, 4)
  assert.deepEqual(
    group.map((p) => p.pieces),
    [2, 5, 0, 5],
  )
  assert.deepEqual(
    group.map((p) => p.wins),
    [0, 0, 0, 0],
  )
})
