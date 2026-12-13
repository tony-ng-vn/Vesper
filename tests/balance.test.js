import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, view, play, bot } from '../server/games.js'
import { decide } from '../server/bots.js'
import { atRoll } from './fixtures.js'

function move(s, k) {
  assert(play(s, s.turn, String(k)), s.id + ' ' + k)
}
function sealed(s, m) {
  for (const [i, k] of m.entries()) assert(play(s, i, String(k)), s.id + ' ' + k)
}

test('Bagh-Chal records public destinations only and takes a fifth goat immediately', () => {
  const s = start('goats')
  for (let turn = 0; turn < 4; turn++) {
    move(s, 1)
    const from = turn % 2 ? 2 : 0
    move(s, from)
    move(s, 'back')
    assert.equal(s.recalled?.length ?? 0, turn)
    move(s, from)
    move(s, 2 - from)
    assert.equal(s.recalled.length, turn + 1)
    assert.equal(s.recalled.at(-1)[3].length, 25)
  }
  move(s, 1)
  const snapshot = JSON.stringify(s)
  for (const r of [0, 0.31, 0.99]) {
    const resumed = JSON.parse(snapshot)
    const choose = () => atRoll(r, () => bot(resumed, 1, 'expert'))
    assert.equal(choose(), '0')
    move(resumed, 0)
    assert.equal(choose(), '2')
    move(resumed, 2)
    assert.equal(resumed.winner, 1)
    assert.equal(resumed.score[1], 5)
    // Earlier games kept the last selected tiger on the empty source.
    for (const ended of [resumed, { ...resumed, from: 0 }]) {
      for (const seat of [0, 1]) {
        const last = view(ended, seat)
        assert.equal(last.cells[0].text, '·')
        assert.equal(last.cells[2].text, '♜')
        assert.equal(
          last.cells.some((c) => c.lit),
          false,
        )
        assert.deepEqual(last.actions, [])
        assert.equal(last.hint, 'Five goats captured')
      }
    }
  }
  assert.equal(JSON.stringify(s), snapshot)
})

test('Public movement memory stays bounded and survives saving between piece and destination', () => {
  for (const id of ['mill', 'goats']) {
    let s = start(id),
      seen = 0
    for (let n = 0; n < 450 && !s.over; n++) {
      const v = view(s, s.turn)
      assert.equal(v.recalled, undefined)
      const from = v.cells.findIndex((c) => c.lit)
      const action = v.actions.find((a) => a.id !== 'back')
      if (from >= 0) s = JSON.parse(JSON.stringify(s))
      move(s, action.id)
      if (from >= 0) seen++
      assert.equal(s.recalled?.length ?? 0, Math.min(12, seen))
      if (seen) assert.equal(s.recalled.at(-1)[3].length, id === 'mill' ? 49 : 25)
    }
    assert(s.over)
    assert(seen >= 12)
  }
})

test('Covenant residents can open both ways and protect a one-betrayal lead', () => {
  const s = start('pact', ['Mara', 'Noor'])
  assert.equal(
    atRoll(0.01, () => bot(s, 0, 'expert')),
    '1',
  )
  assert.equal(
    atRoll(0.99, () => bot(s, 0, 'expert')),
    '0',
  )
  sealed(s, [1, 0])
  for (let i = 0; i < 4; i++) sealed(s, [0, 0])
  assert.deepEqual(s.score, [17, 12])
  const defend = bot(s, 0, 'expert')
  assert.equal(defend, '1')
  sealed(s, [defend, 1])
  assert.equal(s.winner, 0)
})

test('A truthful winning final witness claim cannot turn into an unnecessary gamble', () => {
  for (let value = 1; value <= 9; value++) {
    const s = start('claim')
    s.turn = 1
    s.round = 6
    s.h = [[9], [value]]
    s.score = [Math.min(8, value) - 1, 0]
    const action = atRoll(0.01, () => bot(s, 1, 'expert'))
    assert.equal(action, String(value))
    move(s, action)
    for (const response of ['check', 'trust']) {
      const t = structuredClone(s)
      move(t, response)
      assert.equal(t.winner, 1)
    }
  }
})

test('Oracle uses balanced visible questions and guesses when only three possibilities remain', () => {
  const s = start('oracle')
  const alternatives = new Set()
  for (let n = 4; n <= 24; n++) {
    s.possible[0] = Array.from({ length: n }, (_, i) => i + 1)
    for (const r of [0.01, 0.3, 0.66, 0.99]) {
      const action = atRoll(r, () => bot(s, 0, 'expert'))
      assert.match(action, /^q[0-3]$/)
      if (n === 24) alternatives.add(action)
      const next = structuredClone(s)
      next.secret[1] = n
      move(next, action)
      assert(Math.abs(n - 2 * next.possible[0].length) <= 1)
    }
  }
  assert(alternatives.size >= 2)
  // All 2,024 possible three-number sets, regardless of any displayed secret.
  for (let a = 1; a <= 22; a++)
    for (let b = a + 1; b <= 23; b++)
      for (let c = b + 1; c <= 24; c++) {
        s.possible[0] = [a, b, c]
        const v = view(s, 0)
        assert([a, b, c].includes(Number(decide(v, 'expert'))))
      }
})

test('Gold Standard saves a complete collection for the three unopposed colours', () => {
  const s = start('bound')
  delete s.splitLots // Original tables discard equal bids.
  s.lots = [
    [0, 6],
    [1, 6],
    [2, 6],
    [1, 8],
    [2, 7],
    [0, 9],
  ]
  for (let i = 0; i < 3; i++) sealed(s, [0, 4])
  assert.deepEqual(s.coins, [12, 0])
  for (let i = 0; i < 3; i++) {
    const action = atRoll(0.5, () => bot(s, 0, 'expert'))
    assert.equal(action, '1')
    sealed(s, [action, 0])
  }
  assert.equal(s.winner, 0)
  assert.deepEqual(s.score, [23, 12])
})

test('Thread of Gold at the original corner has a second-seat matching strategy against every first-seat line', () => {
  // Pair the four remaining top cells horizontally and the lower rows
  // vertically. After every response the remaining cells still form pairs.
  const partner = (k) => (k < 5 ? (k % 2 ? k + 1 : k - 1) : k + (Math.floor(k / 5) % 2 ? 5 : -5))
  let leaves = 0
  function visit(s) {
    assert.equal(s.turn, 0)
    const choices = view(s, 0).actions
    assert(choices.length)
    for (const { id } of choices) {
      const next = structuredClone(s)
      move(next, id)
      assert(!next.over, 'The matching must always leave a response')
      move(next, partner(+id))
      if (next.over) {
        assert.equal(next.winner, 1)
        leaves++
      } else visit(next)
    }
  }
  const legacy = start('path')
  legacy.pos = 0
  legacy.b.fill(0)
  legacy.b[0] = 1
  visit(legacy)
  assert(leaves > 0)
})

test('Thread of Gold gives both seats half the winning openings and preserves the pawn through saves', () => {
  const old = Math.random
  let n = 0
  const count = Array(25).fill(0)
  try {
    Math.random = () => {
      n++
      return 0.5
    }
    start('path')
    // A common multiple of the two colour-class sizes. Cross independent
    // colour and cell quantiles so this check has no statistical tolerance.
    for (const first of [0.25, 0.75])
      for (let k = 0; k < 156; k++) {
        let j = 0
        Math.random = () => (++j === n - 1 ? first : (k + 0.5) / 156)
        const s = start('path')
        assert.equal(s.b.filter(Boolean).length, 1)
        assert.equal(s.b[s.pos], 1)
        count[s.pos]++
        const original = view(s, 0)
        assert.equal(original.cells[s.pos].text, '♟')
        assert.deepEqual(view(JSON.parse(JSON.stringify(s)), 0), original)
      }
  } finally {
    Math.random = old
  }
  assert.deepEqual(
    count,
    Array.from({ length: 25 }, (_, i) => (i % 2 ? 13 : 12)),
  )
})

test('All 25 starts admit the predicted matching strategy against every legal opposing continuation', (t) => {
  // Along a serpentine traversal consecutive squares share an edge. Starting
  // on an even index splits it into two even-length paths. At an odd index
  // seat zero can take the preceding square first. The sole unpaired tile
  // then has even parity and the opposing player can never step onto it.
  const snake = Array.from({ length: 25 }, (_, i) => (Math.floor(i / 5) % 2 ? i + 4 - 2 * (i % 5) : i))
  const leaves = [0, 0]
  for (let k = 0; k < snake.length; k++) {
    const s = start('path')
    s.b.fill(0)
    s.pos = snake[k]
    s.b[s.pos] = 1
    const winner = k % 2 ? 0 : 1
    if (winner === 0) move(s, snake[k - 1])
    const pair = []
    for (const part of [snake.slice(0, k - (k % 2)), snake.slice(k + 1)]) {
      for (let j = 1; j < part.length; j += 2) {
        pair[part[j - 1]] = part[j]
        pair[part[j]] = part[j - 1]
      }
    }
    function replies(state) {
      assert.equal(state.turn, 1 - winner)
      const choices = view(state, state.turn).actions
      assert(choices.length)
      for (const action of choices) {
        const next = structuredClone(state)
        move(next, action.id)
        assert(!next.over)
        move(next, pair[action.id])
        if (next.over) {
          assert.equal(next.winner, winner)
          assert.equal(next.score[0] + next.score[1], next.b.filter(Boolean).length - 1)
          leaves[winner]++
        } else replies(next)
      }
    }
    replies(s)
  }
  assert(leaves.every(Boolean))
  t.diagnostic('Legal opposing lines covered ' + leaves.join(' and '))
})

test('Replay the original movement loop and its revised match under the same live rules', (t) => {
  const fixture = JSON.parse(
    readFileSync(new URL('../docs/checks/balance-cases.json', import.meta.url), 'utf8'),
  )
  const totals = []
  for (const name of ['baseline', 'final']) {
    const { score, winner, actions } = fixture.runs[name]
    const seen = new Set()
    let repeats = 0,
      s = start(fixture.game, ['Mara', 'Silas'])
    for (let i = 0; i < actions.length; i++) {
      if (i === Math.floor(actions.length / 2)) s = JSON.parse(JSON.stringify(s))
      if (s.from == null && !s.reserve.some(Boolean)) {
        const key = s.turn + '/' + s.b.join(',')
        if (seen.has(key)) repeats++
        seen.add(key)
      }
      move(s, actions[i])
    }
    assert(s.over)
    assert.deepEqual(s.score, score)
    assert.equal(s.winner, winner)
    if (name === 'baseline') assert.equal(s.summary, 'Move limit reached')
    else assert.equal(s.summary, 'Five goats captured')
    totals.push(repeats)
  }
  assert(totals[0] > totals[1])
  t.diagnostic('Return visits in the matched replay ' + totals.join(' and '))
})
