import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start, view, play, bot } from '../server/games.js'
import {
  beginRecord,
  recordMove,
  recordBotMove,
  completeRecord,
  playerRecord,
} from '../server/records.js'
import { coach } from '../public/coach.js'
import { twinChoices, twinRisk } from '../public/twins.js'
import { seenTiles } from '../public/patterns.js'
import { atRoll, withRandom } from './fixtures.js'
import { keyed } from '../scripts/bot-tools.js'
import { twinSolver, twinDuration, twinPlay } from '../scripts/twins.js'

test('Twins count reduction agrees with every hidden arrangement of the last two pairs', () => {
  const solver = twinSolver()
  // Independent information-set search through actual legal moves. Branch
  // only on visible flips, scores and public notes. Earlier observations
  // remain common to every state in each recursive call.
  function search(states) {
    const s = states[0]
    const seat = s.turn
    const scores = view(s, seat).actions.map(({ id }) => {
      const after = states.map((item) => {
        const next = structuredClone(item)
        assert(play(next, seat, id))
        return next
      })
      const groups = Map.groupBy(after, (next) => JSON.stringify(view(next, next.turn)))
      let value = 0
      for (const group of groups.values()) {
        const head = group[0]
        if (head.over) value += group.length * (head.winner === -1 ? 0 : head.winner === seat ? 1 : -1)
        else value += (head.turn === seat ? 1 : -1) * search(group)
      }
      return value
    })
    return Math.max(...scores)
  }
  for (const remaining of [1, 2]) {
    const states = []
    for (let a = 0; a < 4; a++)
      for (let b = a + 1; b < 4; b++) {
        const s = start('pairs')
        const first = Array.from({ length: 4 }, (_, k) => (k === a || k === b ? '♠' : '◆'))
        s.b = [...first, ...'♣♣★★☀☀☽☽✚✚▲▲']
        s.done = Array.from({ length: 12 }, (_, k) => k + 4)
        s.score = [3, 3]
        s.round = 91 - remaining
        states.push(s)
      }
    const { value, scale } = solver.assess(2, 0, 0, 0, remaining)
    assert.equal(value * states.length, scale * search(states))
  }
})

test('a deliberate miss with the new moon can save a lead without showing another pair', () => {
  const s = withRandom(keyed(['twins', 22, 'deal']), () => start('pairs'))
  const users = { north: {}, south: {} }
  const m = { s, ids: ['north', 'south'] }
  s.skill = 'expert'
  m.record = beginRecord(m, users)
  for (const k of [14, 6, 8, 4, 11, 15, 3, 6, 9, 2, 2, 11, 7])
    assert(recordMove(m, s.turn, String(k), 'human'))
  assert.equal(s.turn, 1)
  assert.deepEqual(s.score, [1, 2])
  const v = view(s, 1)
  assert.equal(v.cells[7].text, '☽')
  const known = seenTiles(v.log, s.recalled)
  const legal = v.actions.map((a) => +a.id)
  const risk = twinRisk(legal, known, 7, '☽', s.score, 1, s.round)
  assert.deepEqual(risk, { known: [9, 14, 15], hidden: 6 })
  assert.deepEqual(twinChoices(1, 4, 1), { reveal: -180, withhold: 192 })
  assert.deepEqual(twinSolver().assess(1, 4, 0, 1, 84, 1, true).choices.single, {
    unknown: -216,
    pass: 144,
  })
  const other = structuredClone(s)
  ;[other.b[0], other.b[13]] = [other.b[13], other.b[0]]
  assert.deepEqual(view(other, 1), v)
  for (const draw of [0, 0.45, 0.9]) {
    const id = atRoll(draw, () => bot(s, 1))
    assert(risk.known.includes(+id))
    assert.equal(
      atRoll(draw, () => bot(other, 1)),
      id,
    )
  }
  assert(atRoll(0, () => recordBotMove(m, 1)))
  assert.equal(s.turn, 0)
  assert.deepEqual(s.score, [1, 2])
  const review = playerRecord(completeRecord('twins', m, users), 'south')
  const last = review.events.at(-1)
  assert.equal(last.id, '9')
  assert.match(coach(review, last), /6 unseen.*☽.*3 would reveal.*B3/)
  assert.doesNotMatch(coach({ ...review, partial: true }, last), /deliberate miss/)
  assert.equal(twinRisk(legal, known, 7, '☽', s.score, 1, 89), undefined)
  assert.equal(twinRisk(legal, new Map([...known, [7, '☽']]), 7, '☽', s.score, 1, 7), undefined)
})

test('the compact reveal comparison agrees with the general solver in all 120 count and lead cases', () => {
  const solver = twinSolver(['collect', 'collect'])
  let checks = 0,
    strict = 0
  for (let u = 0; u < 8; u++)
    for (let s = 1; u + s <= 8; s++) {
      const done = 8 - u - s
      for (let d = -done; d <= done; d += 2) {
        const { unknown, pass } = solver.assess(u, s, 0, d, 25, 0, true).choices.single
        const { reveal, withhold } = twinChoices(u, s, d)
        assert(unknown === reveal)
        assert((pass ?? -Infinity) === withhold)
        if (withhold > reveal) strict++
        checks++
      }
    }
  assert.deepEqual([checks, strict], [120, 38])
})

test('forward Twins probabilities recover the backward value and the chosen policy keeps making progress', () => {
  for (const rule of ['free', 'collect']) {
    const solver = twinSolver([rule, rule])
    const { points } = solver.assess(8, 0, 0, 0, 90)
    const flow = twinDuration(rule, solver)
    assert(Math.abs(points - flow.points) < 1e-11)
    if (rule === 'free') {
      assert(flow.capped > 0.43 && flow.capped < 0.44)
      assert(flow.attempts > 54)
    } else {
      assert.equal(flow.capped, 0)
      assert.equal(flow.repeated, 0)
      assert(flow.attempts < 14)
    }
  }
  const { results } = twinPlay(32, 31491)
  for (const row of Object.values(results)) {
    assert.equal(row.caps, 0)
    assert.equal(row.missed, 0)
    assert(row.withheld > 0)
  }
  assert(results['expert/expert'].max <= 24)
})
