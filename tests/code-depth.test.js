import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, bot, play, view } from '../server/games.js'
import { beginRecord, recordMove } from '../server/records.js'
import { codeOptions } from '../public/patterns.js'
import { coach } from '../public/coach.js'
import { bestTree } from '../scripts/code-depth.js'

function example(id, secret, opening, attempts = 1) {
  const m = { s: start(id), ids: ['reader', 'partner'] }
  m.s[id === 'order' ? 'seq' : 'secret'] = [...secret].map(Number)
  m.record = beginRecord(m, { reader: {} })
  for (const digit of opening.repeat(attempts)) assert(recordMove(m, 0, digit, 'human'))
  const event = m.record.events.at(-1)
  const tip = coach({ ...m.record, seat: 0 }, event)
  return { tip, s: m.s }
}

test('Private review prices an impossible probe using the revealed clue alone', () => {
  const rows = [
    [
      'cipher',
      '1235',
      '6234',
      '1234',
      /360 possible codes to 8.*1245 is ruled out.*at most 2.*leave 3/,
    ],
    ['lock', '164', '626', '123', /216 possible codes to 48.*245 is ruled out.*at most 13.*leave 14/],
    [
      'order',
      '21345',
      '15342',
      '12345',
      /120 possible orders to 10.*13254 is ruled out.*at most 4.*leave 6/,
    ],
  ]
  for (const [id, a, b, opening, text] of rows) {
    const left = example(id, a, opening)
    const right = example(id, b, opening)
    assert.equal(left.tip, right.tip)
    assert.match(left.tip, text)
    assert(left.tip.length < 160)
    assert.deepEqual(view(left.s, 0), view(right.s, 0))
    assert.equal(bot(left.s, 0), bot(right.s, 0))
  }
})

test('Save the last attempt for an answer that still fits', () => {
  const { tip, s } = example('lock', '164', '123', 7)
  assert.match(tip, /last attempt.*still fits/)
  assert(!tip.includes('ruled out'))
  assert(play(s, 0, '6'))
  assert(play(s, 0, '4'))
  assert.equal(bot(s, 0), '3')
  assert(play(s, 0, 'undo'))
  assert(play(s, 0, '1'))
  assert.equal(bot(s, 0), 'undo')
})

test('A legal eliminated probe can be essential even with two guesses left', () => {
  const indices = [0, 1, 2, 3, 4, 5]
  const matrix = indices.map((q) => indices.map((t) => (t === q ? 4 : 0)))
  // The opener distinguishes itself and 5. All four other secrets return
  // zero. Only 5 can then tell all four apart with one more clue.
  matrix[0][5] = 1
  matrix[5] = [0, 0, 1, 2, 3, 4]
  const book = { indices, matrix, exact: 4, fanout: 4, roots: [0] }
  const full = bestTree(book)
  assert.equal(full.depth, 3)
  assert.equal(full.root.cost, 15)
  assert.equal(full.root.children.get(0).guess, 5)
  const direct = bestTree(book, true)
  assert.equal(direct.depth, 5)
  assert.equal(direct.root.cost, 17)
})

test('The same visible decisions finish all 696 secrets at the certified depths', () => {
  // Run each distinct input once, and apply its chosen digit to every
  // game with that input. The offline proof tests every seat separately.
  for (const [id, want] of [
    ['lock', [1, 4, 37, 136, 38]],
    ['cipher', [1, 6, 68, 196, 89]],
    ['order', [1, 2, 13, 38, 57, 9]],
  ]) {
    const initial = codeOptions(id, []).map((secret) => {
      const state = start(id)
      state[id === 'order' ? 'seq' : 'secret'] = secret
      return state
    })
    const histogram = want.map(() => 0)
    function visit(states) {
      const first = states[0]
      const choice = bot(first, 0)
      assert(/^[1-6]$/.test(choice))
      const groups = new Map()
      for (const s of states) {
        assert(play(s, 0, choice))
        if (s.over) {
          assert.equal(s.winner, 0)
          histogram[s.round - 1]++
        } else {
          const clue = s.log[0]
          if (!groups.has(clue)) groups.set(clue, [])
          groups.get(clue).push(s)
        }
      }
      for (const next of groups.values()) visit(next)
    }
    visit(initial)
    assert.deepEqual(histogram, want)
  }
})
