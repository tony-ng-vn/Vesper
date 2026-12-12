import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, bot, catalog, start } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'
import { poker, trio } from '../public/scoring.js'
import { lesson } from '../public/patterns.js'
function record(id, setup, moves) {
  const users = { one: {}, two: {} }
  const m = { s: start(id), ids: ['one', 'two'], human: true }
  setup(m.s)
  m.record = beginRecord(m, users)
  for (const [i, move] of moves) assert.ok(recordMove(m, i, String(move), 'human'))
  const row = completeRecord('private', m, users)
  return m.ids.map((u) => playerRecord(row, u))
}
function note(r, i = 0) {
  return coach(r, r.events[i], i)
}
test('Coach uses only the participant’s event, never a missing or sealed outcome', () => {
  const [a, b] = record('bells', () => {}, [
    [0, 3],
    [1, 1],
    [0, 7],
  ])
  assert.match(note(a, 0), /17 seconds/)
  assert.equal(note(a, 1), '')
  assert.equal(coach(a, b.events[0], 0), '')
  assert.equal(coach(a, undefined, 3), '')
  const earlier = note(a, 0)
  a.events[1].id = '19'
  assert.equal(note(a, 0), earlier)
})
test('Board tips respect turn order, masked ownership, board edges and stack heights', () => {
  const [a] = record(
    'five',
    (s) => {
      for (let i = 0; i < 4; i++) s.b[11 + i] = 1
    },
    [[0, 0]],
  )
  assert.match(note(a), /E2.*blocked/)
  const [b] = record(
    'five',
    (s) => {
      for (let i = 0; i < 4; i++) s.b[7 + i] = 0
    },
    [[0, 11]],
  )
  assert.match(note(b), /^G1 would have/)
  const [, masked] = record('blind', () => {}, [
    [0, 4],
    [1, 9],
    [0, 5],
    [1, 10],
    [0, 6],
    [1, 11],
    [0, 7],
    [1, 12],
  ])
  assert.match(note(masked, 3), /two winning squares/)
  assert.doesNotMatch(note(masked, 3), /completed a line/)
  masked.partial = true
  assert.equal(note(masked, 3), '')
  const [, stack] = record('stack', () => {}, [
    [0, 2],
    [1, 2],
  ])
  assert.match(note(stack), /stack to 2/)
})
test('Nonterminal maze endpoints, taking a goat, and full-set arithmetic use the actual phase', () => {
  const [tour] = record('tour', () => {}, [[0, 24]])
  assert.doesNotMatch(note(tour), /reached the goal/)
  const [, goat] = record('goats', () => {}, [
    [0, 1],
    [1, 0],
    [1, 2],
  ])
  assert.equal(note(goat), '')
  assert.match(note(goat, 1), /captured the goat at B1/)
  const [gems] = record(
    'gems',
    (s) => {
      s.lots = [1, 1, 2, 0, 2, 0, 0, 1]
    },
    [
      [0, 3],
      [1, 1],
      [0, 2],
      [1, 1],
    ],
  )
  assert.match(note(gems, 1), /1 matching jewel.*3 points/)
  const [ledger] = record(
    'ledger',
    (s) => {
      s.score = [19, 13]
      s.b[0] = 8
    },
    [[0, 0]],
  )
  assert.match(note(ledger), /27.*25/)
})
test('The coach evaluates the shown dice and cards without the unshown hand', () => {
  const [dice] = record(
    'dice',
    (s) => {
      s.d[0] = [3, 3, 3, 6]
    },
    [
      [0, 0],
      [1, 0],
    ],
  )
  assert.match(note(dice), /Discarding 6.*three of a kind/)
  const [river] = record(
    'river',
    (s) => {
      s.deck = [0, 1, 2, 3, 4, 25, 7, 10, 12]
    },
    [
      [0, 0],
      [1, 0],
    ],
  )
  assert.match(note(river), /Discarding K♥.*straight flush/)
  const [claim] = record(
    'doubt',
    (s) => {
      s.h[0] = [2, 2, 2]
    },
    [[0, 8]],
  )
  assert.match(note(claim), /your own dice/i)
})
test('Coach covers auction, quiz and board decisions without injecting markup or consulting later turns', () => {
  const users = { north: {}, south: {} }
  for (const { id } of catalog()) {
    const m = { s: start(id), ids: ['north', 'south'], human: true }
    m.record = beginRecord(m, users)
    for (let j = 0; j < 700 && !m.s.over; j++) {
      const i = active(m.s, 0) ? 0 : 1
      assert.ok(recordMove(m, i, bot(m.s, i, 'expert'), 'human'), id)
    }
    assert.ok(m.s.over, id)
    const row = completeRecord(id, m, users)
    for (const owner of m.ids) {
      const r = playerRecord(row, owner)
      const snapshot = JSON.stringify(r)
      for (let i = 0; i < r.events.length; i++) {
        const e = r.events[i]
        const tip = note(r, i)
        assert.equal(typeof tip, 'string', id)
        assert.doesNotMatch(tip, /\b(?:undefined|Infinity|NaN)\b|[<>]|\[object/, id)
        assert.ok(tip.length < 170, id + ' ' + tip)
        assert.equal(tip, coach({ ...r, events: r.events.slice(0, i + 1) }, e, i), id)
        if (e.after?.answer !== undefined) assert.ok(lesson(id, e) || tip, id)
        if (id === 'cube') assert.match(tip, /point/)
      }
      assert.equal(JSON.stringify(r), snapshot, id)
    }
  }
})

test('Shared ranks order ace-low straights, kickers and triples consistently', () => {
  const hand = (cards) =>
    poker(
      cards.split(' ').map((pair) => 'A23456789TJQK'.indexOf(pair[0]) + 13 * 'shcd'.indexOf(pair[1])),
    )
  const ranked = [
    '2s 3s 4s 5s As',
    'Kh Ks Kd Kc 2d',
    'Ah As Ad 2c 2d',
    '2d 4d 8d Td Qd',
    'Th Jh Qh Kh Ad',
    '2h 3h 4h 5h 6d',
    'Ah 2h 3h 4h 5d',
    'As Ac Ad Kh Qd',
    'As Ac Kd Kh Qd',
    'As Ac 4d Kh Qd',
    'As Ad 4s Kd Jd',
    'As 2s 5h 8d Kh',
  ].map(hand)
  for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1] > ranked[i])
  assert.equal(hand('As 2s 5h 8d Kh'), hand('Kd 5d 8c Ah 2h'))
  assert.ok(trio([1, 1, 1]) > trio([4, 5, 6]))
  assert.ok(trio([1, 2, 3]) > trio([6, 6, 5]))
  assert.ok(trio([1, 1, 2]) > trio([6, 5, 3]))
  assert.equal(trio([1, 1, 4]), trio([1, 2, 2]) + 1)
})
