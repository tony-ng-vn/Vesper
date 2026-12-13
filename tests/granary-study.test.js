import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start, view, play, bot } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'
import { granaryPlay } from '../scripts/granary-play.js'
import { seeded } from './fixtures.js'
import { harvestChoices } from '../scripts/granary.js'

test('Granary margin search verifies all legal replies in short endings and refuses a cut-off board', () => {
  function full(s, seat) {
    if (s.over) return s.score[seat] - s.score[1 - seat]
    const values = view(s, s.turn).actions.map(({ id }) => {
      const child = structuredClone(s)
      assert(play(child, s.turn, id))
      return full(child, seat)
    })
    return s.turn === seat ? Math.max(...values) : Math.min(...values)
  }
  const s = seeded(777, () => start('sow'))
  assert(harvestChoices(view(s, 0), 1).capped)
  for (let k = 0; k < 8; k++) {
    const actions = view(s, s.turn).actions
    assert(play(s, s.turn, actions[k % actions.length].id))
  }
  const v = view(s, s.turn)
  const plan = harvestChoices(v)
  assert(!plan.capped)
  for (const { id, net } of plan.choices) {
    const child = structuredClone(s)
    assert(play(child, s.turn, id))
    assert.equal(net + s.score[s.turn] - s.score[1 - s.turn], full(child, s.turn))
  }
})

test('the narrated first harvest, a trailing reply and a saved repeat all agree', () => {
  const s = start('sow', ['North', 'South'])
  s.b = [3, 2, 1, 3, 2, 2, 2, 2, 2, 2, 2, 3]
  assert.equal(view(s, 0).of, 6)
  assert(play(s, 0, '0'))
  assert.deepEqual(s.b.slice(0, 4), [0, 3, 2, 0])
  assert.deepEqual(s.score, [4, 0])
  assert.equal(s.turn, 1)
  assert.equal(s.harvestPick, 2)
  assert(play(s, 1, '4'))
  assert.deepEqual(s.score, [4, 3])
  assert.deepEqual([s.turn, s.round, s.harvestPick], [1, 2, 1])
  const saved = JSON.parse(JSON.stringify(s))
  assert.deepEqual(view(saved, 1), view(s, 1))
  assert.match(view(saved, 1).hint, /You go again/)
  assert.match(view(saved, 0).hint, /Rival goes again/)
  assert.match(saved.log[0], /South trails and opens/)
  assert(!play(saved, 0, '1'))
  assert(play(saved, 1, '1'))
  assert.equal(saved.turn, 0)
  assert.doesNotMatch(view(saved, 0).hint, /again/)
})

test('taking one to draw level keeps the next pick and forces a win, while taking two loses', () => {
  const users = { a: {}, b: {} }
  const m = { s: start('sow'), ids: ['a', 'b'] }
  const { s } = m
  s.b = [4, 3, 4, 3, 1, 3, 4, 4, 2, 4, 2, 3]
  m.record = beginRecord(m, users)
  for (const id of [7, 0, 14, 2, 3, 1, 2]) assert(recordMove(m, s.turn, String(id), 'human'))
  assert.deepEqual([s.round, s.harvestPick, s.turn], [4, 2, 0])
  assert.deepEqual(s.score, [9, 10])
  assert.equal(bot(s, 0, 'expert'), '15')
  function margin(g) {
    if (g.over) return g.score[0] - g.score[1]
    const values = view(g, g.turn).actions.map(({ id }) => {
      const child = structuredClone(g)
      assert(play(child, g.turn, id))
      return margin(child)
    })
    return g.turn === 0 ? Math.max(...values) : Math.min(...values)
  }
  const offers = harvestChoices(view(s, 0))
  for (const { id, net } of offers.choices) {
    const child = structuredClone(s)
    assert(play(child, 0, id))
    assert.equal(margin(child), net - 1)
    assert.equal(net > 1, id === '15')
  }
  assert.equal(offers.best - 1, 3)
  assert.equal(offers.choices.find((c) => c.id === '7').net - 1, -5)
  for (const [line, score, lesson] of [
    [[15, 13, 7, 11, 4], [18, 15], /D4 took 1.*Tied totals.*7 at B4/],
    [[7, 11, 8, 4, 12], [14, 19], /D2 gave your rival.*D4 took 1.*B4.*7/],
  ]) {
    const branch = structuredClone(m)
    const at = branch.record.events.length
    for (const id of line) assert(recordMove(branch, branch.s.turn, String(id), 'human'))
    assert(branch.s.over)
    assert.deepEqual(branch.s.score, score)
    const record = playerRecord(completeRecord('example', branch, users), 'a')
    const decision = record.events.find((e) => e.seq === at + 1)
    assert.equal(decision.before.harvestPick, 2)
    assert.match(coach(record, decision), lesson)
  }
})

test('older saves finish by alternating. A one-pit ending never awards another turn', () => {
  const s = start('sow')
  delete s.harvestPick
  s.b = [3, 2, 1, 3, 2, 2, 2, 2, 2, 2, 2, 3]
  assert.match(view(s, 0).previousRules, /six turns apiece/)
  assert.equal(view(s, 0).harvestPick, undefined)
  assert(play(s, 0, '0'))
  assert(play(s, 1, '4'))
  assert.deepEqual([s.turn, s.round], [0, 3])
  assert.deepEqual(s.score, [4, 3])
  assert.deepEqual(s.log, [])
  while (!s.over) {
    const seat = s.turn
    assert(play(s, seat, bot(s, seat, 'expert')))
    assert.equal(s.turn, 1 - seat)
  }
  const end = start('sow')
  end.b = Array(12).fill(0)
  end.b[3] = 1
  end.score = [10, 14]
  end.round = 5
  end.harvestPick = 2
  assert(play(end, 0, '3'))
  assert(end.over)
  assert.equal(end.winner, 1)
  assert.equal(view(end, 0).play, false)
  assert.equal(view(end, 1).play, false)
})

test('ordinary play gives one pick each per round and never allows a third in a row', () => {
  const comparison = granaryPlay(8, 24924, false)
  assert.equal(comparison.maxStreak, 2)
  assert(comparison.behind > 0 && comparison.ties > 0)
  assert.equal(granaryPlay(8, 24924, true).maxStreak, 1)
})

test('three earlier Granary deals include a rare second-seat win and a symmetric draw', () => {
  for (const [digits, expected] of [
    ['111111111112', 1],
    ['111111111111', 0],
    ['111111411432', -1],
  ]) {
    const s = start('sow')
    delete s.harvestPick
    s.b = digits.split('').map(Number)
    const result = harvestChoices(view(s, 0))
    assert.equal(result.best, expected)
    if (expected < 0) assert(result.choices.every((m) => m.net < 0))
  }
})

import { perimeter } from '../public/granary.js'
import { sequence, harvestFrames } from '../studio/sequence.js'
test('Granary film conserves each visible seed, scoring and passing the turn exactly as the table does', () => {
  const [shot] = sequence('sow')
  const scene = structuredClone(shot.board)
  const film = harvestFrames(scene)
  const s = start('sow')
  s.b = scene.pits.slice()
  const sum = (x) => x.reduce((a, b) => a + b, 0)
  const total = sum(s.b)
  for (const frame of film.beats) {
    const airborne = frame.to === undefined ? 0 : frame.count
    assert.equal(sum(frame.board) + sum(frame.score) + airborne, total)
    assert(frame.board.every((n) => Number.isInteger(n) && n >= 0))
  }
  for (const frame of [film.first, film.reply, film.last]) {
    assert.deepEqual(s.b, frame.board)
    assert.deepEqual(s.score, frame.score)
    assert.equal(s.turn, frame.seat)
    if (frame.from !== undefined) assert(play(s, s.turn, String(perimeter[frame.from])))
  }
  assert.deepEqual(s.score, [4, 3])
  assert.equal(s.turn, 1)
  assert.deepEqual(scene, shot.board)
})
