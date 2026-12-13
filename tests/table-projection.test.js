// The tabletop may use structured data, but it must learn no more about
// a hidden rival than the original written hints and prompts disclosed.
import test from 'node:test'
import assert from 'node:assert/strict'
import { start, view, play } from '../server/games.js'

for (const [id, key] of [
  ['gems', 'gems'],
  ['bound', 'cache'],
]) {
  test(id + ' displays just this seat’s inventory, independent of unshown rival inventory', () => {
    const s = start(id)
    s[key][0] = [0, 1, 1]
    s[key][1] = [1, 0, 0]
    const a = view(s, 0)
    assert.deepEqual(a.holdings, s[key][0])
    assert.notEqual(a.holdings, s[key][0])
    assert.deepEqual(view(s, 1).holdings, s[key][1])
    s[key][1] = [0, 1, 0]
    assert.deepEqual(view(s, 0), a)
    assert.ok(play(s, 1, '0'))
    assert.deepEqual(view(s, 0), a)
    assert.equal(view(s, 1).sealed, '0')
  })
}
test('Over / Under shares the dealer, never the sealed prediction or remaining hand', () => {
  const s = start('small')
  const a = view(s, 0)
  assert.equal(a.dealer, s.dealer)
  assert.equal(view(s, 1).dealer, a.dealer)
  assert.ok(play(s, 1, '1'))
  assert.deepEqual(view(s, 0), a)
  s.hands[1].pop()
  assert.deepEqual(view(s, 0), a)
})
test('The Great Square exposes sixteen totals in board order, including after a swap', (t) => {
  t.mock.method(Math, 'random', () => 0.999)
  const s = start('seven')
  assert.ok(s.score[0] > 0)
  for (const move of [null, '0', '26']) {
    if (move !== null) assert.ok(play(s, 0, move))
    const m = view(s, 0)
    const lines = Array(16).fill(0)
    m.cells.forEach(({ text }, k) => {
      const x = k % 7,
        y = Math.floor(k / 7)
      lines[y] += Number(text)
      lines[7 + x] += Number(text)
      if (x === y) lines[14] += Number(text)
      if (x + y === 6) lines[15] += Number(text)
    })
    assert.deepEqual(m.totals, lines)
    assert.equal(m.score[0], lines.filter((x) => x === 175).length)
  }
})

test('Crown awards disclose only resolved rounds, including ties and a restored old table', () => {
  const s = start('crown', ['One', 'Two', 'Three'])
  s.pots = [3, -4, 5, 2, -2, 1, 4]
  const first = view(s, 0)
  assert.equal(first.awards, undefined)
  assert.ok(play(s, 2, '6'))
  assert.ok(play(s, 1, '6'))
  assert.deepEqual(view(s, 0), first)
  assert.ok(play(s, 0, '1'))
  const second = view(s, 0)
  assert.deepEqual(second.awards, { 1: -1 })
  assert.equal(second.strip[0].awarded, undefined)
  assert.ok(play(s, 1, '5'))
  assert.deepEqual(view(s, 0), second)
  assert.ok(play(s, 2, '3'))
  assert.ok(play(s, 0, '2'))
  assert.deepEqual(view(s, 2).awards, { 1: -1, 2: 0 })
  assert.deepEqual(second.awards, { 1: -1 })
  // A save from before the feature can resume without fabricating winners.
  delete s.awards
  assert.equal(view(s, 2).awards, undefined)
  for (const seat of [2, 0, 1]) assert.ok(play(s, seat, String([6, 1, 4][seat])))
  assert.deepEqual(view(s, 0).awards, { 2: 0, 3: 0 })
})
test('Three of a Kind reveals only the kept dice of the last completed round', () => {
  const s = start('dice')
  for (let i = 0; i < 5; i++) {
    s.d = [
      [2, 3, 4, 1],
      [6, 4, 3, 2],
    ]
    const mine = view(s, 0)
    assert.equal(mine.trios, undefined)
    assert.ok(play(s, 1, '0'))
    assert.deepEqual(view(s, 0), mine)
    assert.equal(view(s, 1).trios, undefined)
    assert.ok(play(s, 0, '3'))
  }
  assert.ok(s.over)
  assert.equal(s.winner, -1)
  const hands = view(s, 1).trios
  assert.deepEqual(hands, [
    [2, 3, 4],
    [4, 3, 2],
  ])
  hands[1].push(6)
  assert.deepEqual(view(s, 0).trios, [
    [2, 3, 4],
    [4, 3, 2],
  ])
  delete s.trios
  assert.equal(view(s, 0).trios, undefined)
})
for (const id of ['goats', 'mill']) {
  test(id + ' reserve follows placement and does not consume a piece twice', () => {
    const s = start(id)
    const first = view(s, 0)
    const expected = id === 'goats' ? [20, 0] : [9, 9]
    assert.deepEqual(first.reserve, expected)
    const waiting = view(s, 1)
    assert.deepEqual(waiting.actions, [])
    assert.deepEqual(waiting.lines, first.lines)
    waiting.lines[0][0] = -1
    waiting.cells[0].text = ''
    assert.deepEqual(view(s, 0), first)
    const { id: move } = first.actions[0]
    assert.ok(play(s, 0, move))
    assert.equal(play(s, 0, move), false)
    assert.deepEqual(view(s, 1).reserve, [expected[0] - 1, expected[1]])
    assert.deepEqual(view(s, 0).reserve, view(s, 1).reserve)
    assert.deepEqual(first.reserve, expected)
  })
}

test('Only the player who discarded sees the three kept dice while waiting', () => {
  for (let seat = 0; seat < 2; seat++) {
    for (let index = 0; index < 4; index++) {
      const s = start('dice')
      s.d = [
        [5, 3, 5, 4],
        [2, 6, 1, 3],
      ]
      assert.equal(view(s, seat).kept, undefined)
      const other = view(s, 1 - seat)
      assert.ok(play(s, seat, String(index)))
      const expected = s.d[seat].filter((_, k) => k !== index)
      const result = view(s, seat)
      assert.deepEqual(result.kept, expected)
      result.kept[0] = 0
      assert.deepEqual(view(s, seat).kept, expected)
      assert.deepEqual(view(s, 1 - seat), other)
      assert.ok(play(s, 1 - seat, '2'))
      for (let i = 0; i < 2; i++) assert.equal(view(s, i).kept, undefined)
    }
  }
})
