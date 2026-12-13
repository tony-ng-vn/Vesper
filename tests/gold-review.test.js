import test from 'node:test'
import assert from 'node:assert/strict'
import { start, bot } from '../server/games.js'
import { bidLesson } from '../public/gold-review.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { atRoll } from './fixtures.js'

test('A replayed one-point lead is worth more than the whole remaining lot', () => {
  const create = (seat, reply) => {
    const users = { a: {}, b: {} }
    const m = { ids: ['a', 'b'], s: start('bound') }
    m.s.lots = [
      [0, 4],
      [1, 4],
      [0, 8],
      [1, 6],
      [2, 4],
      [2, 6],
    ]
    m.record = beginRecord(m, users)
    for (const [a, b] of [
      [2, 0],
      [0, 2],
      [2, 0],
      [0, 2],
      [0, 1],
    ]) {
      assert.ok(recordMove(m, seat, String(a), 'human'))
      assert.ok(recordMove(m, 1 - seat, String(b), 'human'))
    }
    assert.ok(recordMove(m, 1 - seat, String(reply), 'human'))
    for (const roll of [0.08, 0.47, 0.94])
      assert.equal(
        atRoll(roll, () => bot(m.s, seat, 'expert')),
        '0',
      )
    assert.ok(recordMove(m, seat, '4', 'human'))
    const replay = playerRecord(completeRecord('example', m, users), m.ids[seat])
    return replay.events.at(-1)
  }
  for (const seat of [0, 1]) {
    const e = create(seat, 0),
      alternative = create(seat, 4)
    assert.notEqual(e.after.note, alternative.after.note)
    const lesson = bidLesson(e.before, seat, 4)
    assert.equal(lesson, bidLesson(alternative.before, seat, 4))
    assert.match(lesson, /Bid 0 instead to guarantee a win/)
    assert.match(bidLesson(e.before, seat, 0), /guarantees a win/)
    assert.equal(bidLesson(e.before, seat, 5), undefined)
    assert.equal(bidLesson({ ...e.before, splitLots: false }, seat, 4), undefined)
    assert.equal(bidLesson({ ...e.before, score: [20, 21] }, seat, 4), undefined)
    assert.equal(bidLesson({ ...e.before, strip: e.before.strip.slice(0, 5) }, seat, 4), undefined)
  }
})

test('A whole lot cannot appear in a record without a purchase. Free halves can.', () => {
  const b = {
    round: 2,
    strip: ['R4', 'B8', 'Y6', 'B6', 'R4', 'Y4'].map((text) => ({ text })),
    score: [12, 12],
    splitLots: true,
    prompt: 'Your coins  12  ·  Rival  12',
    legal: ['0', '1', '2', '3', '4'],
    hint: 'Red / Blue / Yellow   ·   4  /  0  /  0',
  }
  assert.equal(bidLesson(b, 0, 0), undefined)
  b.hint = 'Red / Blue / Yellow   ·   2  /  0  /  0'
  const trial = bidLesson(b, 0, 0)
  assert.match(trial, /^0 against [0-4]/)
  for (const offer of [1, 3, 4]) assert.equal(bidLesson(b, 0, offer), bidLesson({ ...b }, 0, offer))
  b.strip[1].text = 'B6'
  assert.notEqual(bidLesson(b, 0, 0), trial)
  assert.equal(bidLesson(b, 0, 0), bidLesson({ ...b }, 0, 0))
})
