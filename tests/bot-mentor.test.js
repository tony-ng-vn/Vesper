import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start, bot, play, view } from '../server/games.js'
import {
  beginRecord,
  recordMove,
  recordBotMove,
  playerRecord,
  completeRecord,
} from '../server/records.js'
import { coach } from '../public/coach.js'

const users = { left: {}, right: {} }
function match(id, names) {
  const m = { s: start(id, names), ids: ['left', 'right'] }
  m.record = beginRecord(m, users)
  return m
}
function tip(m, n = -1) {
  const r = playerRecord(completeRecord('test', m, users), 'left')
  return coach(r, r.events.at(n), n)
}
function fixed(draw, fn) {
  const original = Math.random
  Math.random = () => draw
  try {
    return fn()
  } finally {
    Math.random = original
  }
}

test('Twins remembers completed public flips only, even after the six-row clue list has moved on', () => {
  const m = match('pairs')
  m.s.skill = 'expert'
  m.s.b = [...'☽♠◆☽★✚☀▲♣♠◆★✚☀▲♣']
  for (const [a, b] of [[0, 1], [2, 3], ...Array(6).fill([4, 5])]) {
    const prior = structuredClone(m.s.recalled)
    assert.ok(recordMove(m, m.s.turn, String(a), 'human'))
    assert.deepEqual(m.s.recalled, prior)
    assert.ok(recordMove(m, m.s.turn, String(b), 'human'))
  }
  assert.ok(m.s.log.every((line) => !line.includes('☽')))
  assert.equal(m.s.recalled.length, 6)
  assert.equal(view(m.s, 0).recalled, undefined)
  const other = structuredClone(m.s)
  ;[other.b[6], other.b[8]] = [other.b[8], other.b[6]]
  assert.equal(bot(other, 0), bot(m.s, 0))
  m.s = JSON.parse(JSON.stringify(m.s))
  assert.ok(recordBotMove(m, 0))
  const earlier = tip(m)
  assert.match(earlier, /A1 and D1.*☽/)
  assert.ok(recordBotMove(m, 0))
  assert.equal(m.s.score[0], 1)
  assert.equal(earlier, tip(m, -2))
  assert.match(tip(m), /earlier reveal/)
  assert.equal(m.s.turn, 0)
})
test('Relaxed opponents act on a forced public clue and avoid an empty Oracle question', () => {
  const h = start('hunt')
  h.target = 35
  assert.ok(play(h, 0, '0'))
  assert.equal(
    fixed(0, () => bot(h, 1, 'relaxed')),
    '35',
  )
  const o = match('oracle')
  o.s.possible[0] = [2, 4, 8, 10]
  o.s.secret[1] = 8
  for (const draw of [0, 0.3, 0.75, 0.99]) {
    const move = fixed(draw, () => bot(o.s, 0, 'relaxed'))
    assert.ok(['q0', 'q3'].includes(move))
  }
  assert.ok(recordMove(o, 0, 'q1', 'human'))
  assert.match(tip(o), /same answer/)
  assert.equal(o.s.possible[0].length, 4)
})
test('House Covenant residents differ on opening trust and cover a last-round lead', () => {
  const bold = match('pact', ['Sable', 'Rook'])
  const careful = match('pact', ['Iris', 'Rook'])
  assert.equal(
    fixed(0.24, () => bot(bold.s, 0, 'house')),
    '1',
  )
  assert.equal(
    fixed(0.24, () => bot(careful.s, 0, 'house')),
    '0',
  )
  for (let j = 0; j < 5; j++) {
    assert.ok(recordMove(bold, 0, j ? '0' : '1', 'human'))
    assert.ok(recordMove(bold, 1, '0', 'human'))
  }
  assert.equal(bot(bold.s, 0, 'house'), '1')
  assert.ok(recordBotMove(bold, 0))
  assert.ok(recordMove(bold, 1, '1', 'human'))
  assert.equal(bold.s.winner, 0)
  assert.match(tip(bold), /led by five/)
})
test('Gold Standard can counter a steady low bid but cannot see a sealed change of plan', () => {
  const m = match('bound')
  m.s.lots = [
    [0, 9],
    [1, 8],
    [2, 7],
    [0, 5],
    [1, 6],
    [2, 9],
  ]
  m.s.skill = 'expert'
  for (let j = 0; j < 5; j++) {
    assert.ok(recordMove(m, 0, j < 2 ? '1' : '0', 'human'))
    assert.ok(recordMove(m, 1, '0', 'human'))
  }
  const next = () => fixed(0.01, () => bot(m.s, 0))
  assert.equal(next(), '1')
  assert.ok(recordMove(m, 1, '4', 'human'))
  assert.equal(next(), '1')
  assert.ok(recordMove(m, 0, '1', 'human'))
  assert.match(tip(m), /16 bonus points.*\+15/)
  assert.equal(m.s.coins[0], 10)
})
test('Review identifies an open fork, a defensive landing and the third stone needed for a mill', () => {
  const f = match('five')
  for (const k of [1, 2, 3]) f.s.b[k] = 0
  assert.ok(recordMove(f, 0, '4', 'human'))
  assert.match(tip(f), /A1 and F1/)
  const g = match('goats')
  g.s.b[1] = 0
  g.s.reserve[0]--
  g.s.score[0]++
  assert.ok(recordMove(g, 0, '2', 'human'))
  assert.match(tip(g), /blocked a jump over the goat at B1/)
  const m = match('mill')
  assert.ok(recordMove(m, 0, '0', 'human'))
  assert.ok(recordMove(m, 1, '48', 'human'))
  assert.ok(recordMove(m, 0, '3', 'human'))
  assert.match(tip(m), /G1 open/)
})
