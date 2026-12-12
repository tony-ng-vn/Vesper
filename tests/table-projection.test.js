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
