import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scores, exchangeRank } from '../public/review.js'

test('Review totals keep the same perspective as live play without mutating the archive', () => {
  const duel = Object.freeze([2, 3])
  assert.equal(scores({ seat: 0 }, duel), '2 – 3')
  assert.equal(scores({ seat: 1 }, duel), '3 – 2')
  assert.equal(scores({ seat: 1, coop: true }, duel), 2)
  assert.equal(scores({ game: 'relay', seat: 1, coop: true }, duel), 2)
  for (const seat of [0, 1]) {
    const r = { game: 'constellation', coop: true, seat }
    assert.equal(scores(r, duel), 'Suns 2 · Moons 3')
    assert.equal(scores(r, [2]), '—')
  }
  assert.equal(scores({ seat: 0, mode: 'solo' }, duel), 2)
  assert.equal(scores({ seat: 1 }, [3, 4, 2]), '3 – 4 – 2')
  assert.equal(scores({ seat: 1 }, [0, 0]), '0 – 0')
})

test('Missing scores remain unknown in a partial match', () => {
  assert.equal(scores({ seat: 1 }, undefined), '—')
  assert.equal(scores({ mode: 'solo' }, null), '—')
  assert.equal(scores({ coop: true }, []), '—')
})

test('Partial Crown history avoids guessing a missing rule or making an invalid swap', () => {
  const row = {
    game: 'crown',
    reason: 'completed',
    seat: 0,
    score: [2, 5],
    events: [
      {
        type: 'move',
        id: '1',
        before: { legal: ['1', '3'], hint: 'Ash  ·  Lowest card wins' },
        after: { reveal: { winner: 0, points: 2, ranks: [1, 2] } },
      },
      {
        type: 'move',
        id: '3',
        before: { legal: ['3'] },
        after: { reveal: { winner: 1, points: 5, ranks: [3, 4], ash: false } },
      },
    ],
  }
  assert.deepEqual(exchangeRank(row, 0, '3').score, [0, 7])
  for (const edit of [
    (row) => delete row.score,
    (row) => delete row.events[0].before,
    (row) => delete row.events[0].before.legal,
    (row) => delete row.events[0].before.hint,
    (row) => delete row.events[1].after.reveal.ash,
    (row) => delete row.events[1].after.reveal.ranks,
  ]) {
    const damaged = structuredClone(row)
    edit(damaged)
    assert.equal(exchangeRank(damaged, 0, '3'), undefined)
  }
})
