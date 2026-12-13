import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start } from '../server/games.js'
import { beginRecord, completeRecord, playerRecord, recordMove } from '../server/records.js'
import { crownLesson } from '../public/review.js'

function replay(rows, pots = [3, 2, 4, -2, 1, 5, -4]) {
  const ids = ['left', 'right', 'third', 'fourth'].slice(0, rows[0].length)
  const users = { left: {} }
  const m = { s: start('crown', ids), season: 'trial', ids }
  m.s.pots = pots
  m.record = beginRecord(m, users)
  for (const row of rows)
    row.forEach((card, seat) => assert(recordMove(m, seat, String(card), seat ? 'bot' : 'human')))
  return playerRecord(completeRecord('example', m, users), 'left')
}

test('Crown reviews distinguish denying a prize from a collision among rivals', () => {
  function tip(...rows) {
    const r = replay(rows)
    return crownLesson(r.events.at(-1), r).tip
  }
  assert.match(tip([2, 7]), /Matching 7 would have burned/)
  assert.match(tip([7, 7]), /Matching 7 burned/)
  assert.match(tip([2, 7, 7]), /rivals tied at 7/)
  assert.match(tip([3, 3], [4, 4], [5, 5], [6, 1]), /Matching 1 would have burned/)
  assert.doesNotMatch(tip([7, 6], [3, 7]), /Matching/)
})

test('A guaranteed Crown finish uses only this guest’s earlier public reveals', () => {
  const r = replay([
    [5, 6, 6],
    [7, 5, 3],
    [6, 7, 7],
    [1, 1, 1],
    [3, 3, 5],
    [2, 4, 2],
    [4, 2, 4],
  ])
  const e = r.events[5]
  const snapshot = structuredClone(r)
  const { tip } = crownLesson(e, r)
  assert.match(tip, /Seal 4 first to lock in first place/)
  assert.deepEqual(r, snapshot)
  r.events.pop()
  delete r.score
  assert.equal(crownLesson(e, r).tip, tip)
  assert.equal(crownLesson(e, { ...r, seat: 1 }).tip, '')
  assert.equal(crownLesson({ ...e, after: undefined }, r).tip, '')
  for (const change of [
    (x) => (x.partial = true),
    (x) => (x.events[2].seat = 1),
    (x) => delete x.events[0].after,
    (x) => (x.events[1].seq = e.seq + 1),
    (x) => (x.events[3].after.reveal.ranks[0] = 7),
    (x) => x.events[5].before.score[1]++,
  ]) {
    const damaged = structuredClone(r)
    change(damaged)
    const brief = crownLesson(damaged.events[5], damaged).tip
    assert(brief)
    assert.doesNotMatch(brief, /lock in|possible rival orders/)
  }
})

test('A shared Crown lead guarantees rank, while the season determines its payout', () => {
  const r = replay(
    [
      [5, 2, 4, 3],
      [3, 5, 7, 2],
      [6, 4, 2, 6],
      [1, 1, 1, 4],
      [4, 7, 5, 7],
      [2, 3, 3, 1],
      [7, 6, 6, 5],
    ],
    [3, 1, -2, 4, 2, 5, -4],
  )
  const { tip } = crownLesson(r.events[5], r)
  assert.match(tip, /Seal 7 first .*share of first place/)
  assert.match(tip, /outright in 4 of 8/)
  assert.doesNotMatch(tip, /piece|bonus/)
})
