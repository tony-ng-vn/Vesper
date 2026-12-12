import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start, play, view, bot } from '../server/games.js'
import { ledgerChoices } from '../scripts/ledger.js'
import { seeded } from './fixtures.js'

test('The Ledger agrees with legal minimax through the last three picks, including busts', () => {
  let bust = 0,
    doubleBust = 0
  function search(s, seat) {
    if (s.over) {
      if (s.score.some((n) => n > 25)) bust++
      if (s.score.every((n) => n > 25)) doubleBust++
      return s.winner === -1 ? 0 : s.winner === seat ? 1 : -1
    }
    const values = view(s, s.turn).actions.map(({ id }) => {
      const next = structuredClone(s)
      assert(play(next, next.turn, id))
      return search(next, seat)
    })
    return s.turn === seat ? Math.max(...values) : Math.min(...values)
  }
  for (const seed of [9, 27, 81, 243]) {
    const s = seeded(seed, () => start('ledger'))
    for (let n = 0; n < 5; n++) {
      const v = view(s, s.turn)
      const first = v.actions.sort((a, b) => Number(v.cells[b.id].text) - Number(v.cells[a.id].text))[0]
      assert(play(s, s.turn, first.id))
    }
    const { choices } = ledgerChoices(view(s, s.turn))
    for (const { id, score } of choices) {
      const next = structuredClone(s)
      assert(play(next, next.turn, id))
      assert.equal(search(next, s.turn), score)
    }
  }
  assert(bust > 0 && doubleBust > 0)
})

test('the largest safe seventh pick gives away 25, while two smaller picks force a bust', () => {
  const users = { north: {}, south: {} }
  const m = { s: start('ledger'), ids: ['north', 'south'] }
  const { s } = m
  s.b = [2, 6, 7, 6, 3, 7, 2, 1, 4, 7, 9, 6, 8, 3, 9, 8, 1, 2, 1, 5, 4, 3, 4, 5, 5]
  m.record = beginRecord(m, users)
  for (const id of [19, 14, 13, 11, 12, 10]) assert(recordMove(m, s.turn, String(id), 'human'))
  assert.deepEqual(s.score, [16, 24])
  const { choices } = ledgerChoices(view(s, 0))
  assert.deepEqual(
    choices.map((m) => [m.id, m.score]),
    [
      ['0', 1],
      ['5', -1],
      ['15', -1],
      ['20', 1],
    ],
  )
  assert(['0', '20'].includes(bot(s, 0, 'expert')))
  for (const id of ['0', '20']) {
    const next = structuredClone(s)
    assert(play(next, 0, id))
    for (const a of view(next, 1).actions) {
      const final = structuredClone(next)
      assert(play(final, 1, a.id))
      assert.equal(final.winner, 0)
      assert(final.score[1] > 25)
    }
    const branch = structuredClone(m)
    assert(recordMove(branch, 0, id, 'human'))
    const review = playerRecord(completeRecord('saved', branch, users), 'north')
    assert.match(coach(review, review.events.at(-1)), /force a win.*Taking more at A2.*C2/)
  }
  assert(recordMove(m, 0, '15', 'human'))
  assert(recordMove(m, 1, '16', 'human'))
  assert.equal(s.winner, 1)
  assert.deepEqual(s.score, [24, 25])
  const review = playerRecord(completeRecord('lost', m, users), 'north')
  assert.match(coach(review, review.events.at(-1)), /A4.*B4.*A1.*force a win/)
})

test('The Ledger preserves the first-seat draw from a reachable opening instead of losing to E2', () => {
  const s = start('ledger')
  s.b = [3, 1, 9, 4, 1, 2, 7, 7, 9, 8, 5, 6, 3, 2, 5, 6, 6, 4, 7, 3, 4, 1, 2, 8, 5]
  const { best, choices } = ledgerChoices(view(s, 0))
  assert.equal(best, 0)
  assert.deepEqual(choices[6], { id: '6', reply: 9, score: -1 })
  const selected = bot(s, 0, 'expert')
  assert.equal(choices.find((m) => m.id === selected).score, 0)
  for (const id of ['6', '9']) assert(play(s, s.turn, id))
  assert.equal(ledgerChoices(view(s, 0)).best, -1)
})
