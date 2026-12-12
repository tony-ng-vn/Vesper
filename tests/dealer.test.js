import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, bot, games, start, view } from '../server/games.js'
import {
  beginRecord,
  recordMove,
  recordBotMove,
  completeRecord,
  playerRecord,
} from '../server/records.js'

const make = (game, count = 2) => {
  const ids = Array.from({ length: count }, (_, i) => 'guest' + i)
  const s = start(game, ids)
  s.skill = 'expert'
  if (game === 'veil') s.botSeats = ids.map(() => true)
  const m = { ids, s }
  m.record = beginRecord(m, {})
  return m
}

function visit(value, callback) {
  if (value && typeof value === 'object') {
    callback(value)
    for (const child of Object.values(value)) visit(child, callback)
  }
}

test('Direct recording agrees with bot then play for all games, including future state and random draws', () => {
  const random = Math.random,
    now = Date.now
  let state = 48753
  Date.now = () => 1800000000000
  Math.random = () => {
    state = (Math.imul(1664525, state) + 1013904223) | 0
    return (state >>> 0) / 4294967296
  }
  try {
    for (const id of Object.keys(games)) {
      const direct = make(id, id === 'crown' ? 8 : 2)
      const separate = structuredClone(direct)
      for (let step = 0; step < 750 && !direct.s.over; step++) {
        const seat = direct.ids.findIndex((_, i) => active(direct.s, i))
        assert.ok(seat >= 0, id)
        const startState = state
        const chosen = bot(separate.s, seat)
        assert.ok(recordMove(separate, seat, chosen, 'bot'), id)
        const endState = state
        state = startState
        const references = new Set()
        visit(direct.s, (obj) => references.add(obj))
        assert.ok(recordBotMove(direct, seat), id)
        assert.equal(state, endState, id)
        assert.equal(direct.record.events.at(-1).id, chosen, id)
        visit(direct.record.events.at(-1).before, (obj) =>
          assert.ok(!references.has(obj), id + ' retained live state'),
        )
      }
      assert.ok(direct.s.over, id)
      assert.deepEqual(direct, separate, id)
    }
  } finally {
    Math.random = random
    Date.now = now
  }
})

test('One current projection per accepted decision with independent per-seat records', () => {
  const m = make('crown')
  const { crown } = games,
    { view: project } = crown
  const seats = []
  try {
    crown.view = function (s, i) {
      seats.push(i)
      return project.call(this, s, i)
    }
    const untouched = structuredClone(m)
    for (const invalid of [undefined, null, 1, { id: '1' }])
      assert.equal(recordMove(m, 0, invalid, 'human'), false)
    assert.deepEqual(m, untouched)
    assert.ok(recordMove(m, 0, '6', 'human'))
    assert.equal(recordBotMove(m, 0), false)
    assert.equal(m.record.events[0].after, undefined)
    assert.ok(recordBotMove(m, 1, 'timeout'))
    assert.deepEqual(seats, [0, 1])
    const row = completeRecord('test', m, { guest0: {}, guest1: {} })
    const left = playerRecord(row, 'guest0').events
    const right = playerRecord(row, 'guest1').events
    assert.equal(left.length, 1)
    assert.equal(right.length, 1)
    assert.equal(left[0].source, 'human')
    assert.equal(right[0].source, 'timeout')
    assert.ok(left[0].before.labels.every((label) => label.endsWith('♦')))
    assert.ok(right[0].before.labels.every((label) => label.endsWith('♠')))
    assert.equal(right[0].before.sealed, undefined)
    assert.equal(right[0].before.pending, undefined)
    assert.equal(playerRecord(row, 'stranger'), null)
    const prior = structuredClone(left)
    m.s.reveal.ranks.fill(0)
    m.s.score.fill(-1)
    m.s.pots.fill(0)
    assert.deepEqual(left, prior)
  } finally {
    crown.view = project
  }
})

test('Lantern Hunt shares only opening scores, with fresh tie-breaking and fresh clues', () => {
  const saved = Math.random
  try {
    const m = make('hunt')
    const picks = new Set()
    for (const draw of [0, 0.25, 0.75, 0.9999]) {
      Math.random = () => draw
      const choice = bot(m.s, 0)
      for (let target = 0; target < 36; target++) {
        m.s.target = target
        assert.equal(bot(m.s, 0), choice)
      }
      picks.add(choice)
    }
    assert.ok(picks.size > 1)
    m.s.target = 35
    assert.ok(recordMove(m, 0, '0', 'human'))
    assert.equal(view(m.s, 1).cells[0].text, '10')
    assert.ok(recordBotMove(m, 1))
    assert.equal(m.s.winner, 1)
  } finally {
    Math.random = saved
  }
})
