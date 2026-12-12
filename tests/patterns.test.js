import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { start, view } from '../server/games.js'
import { recordMove, beginRecord, decisions, completeRecord } from '../server/records.js'
import { signal, triples, lineTotals, lesson } from '../public/patterns.js'
test('Sum of Stars counts exactly 24 straight segments and never crosses a board edge', () => {
  const expected = [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [8, 9, 10, 11],
    [12, 13, 14, 15],
    [0, 4, 8, 12],
    [1, 5, 9, 13],
    [2, 6, 10, 14],
    [3, 7, 11, 15],
    [0, 5, 10, 15],
    [3, 6, 9, 12],
    [1, 6, 11],
    [4, 9, 14],
    [2, 5, 8],
    [7, 10, 13],
  ].flatMap((a) => (a.length === 4 ? [a.slice(0, 3), a.slice(1)] : [a]))
  assert.deepEqual(triples.slice().sort(), expected.slice().sort())
  assert.equal(lineTotals(Array(16).fill(1)).length, 24)
  for (let i = 0; i < 200; i++) {
    const s = start('sum'),
      cells = s.q.cells.map((x) => Number(x.text))
    const t = Number(s.q.hint.match(/(\d+)\?/)[1])
    const hits = expected.filter(([a, b, c]) => cells[a] + cells[b] + cells[c] === t)
    assert.equal(hits.length, Number(s.answer))
    assert.ok(hits.length > 0)
  }
})
test('All puzzle answers stay out of observations and become available for review on resolution', () => {
  for (const game of [
    'scale',
    'sum',
    'rect',
    'cubes',
    'difference',
    'magic',
    'flags',
    'tower',
    'recall',
    'word',
    'mirror',
    'pyramid',
  ]) {
    const m = { s: start(game), ids: ['a', 'b'], human: true }
    const users = { a: { training: true }, b: {} }
    m.record = beginRecord(m, users)
    for (let j = 0; j < 5; j++) {
      const key = m.s.answer
      assert.equal(view(m.s, 1).answer, undefined)
      assert.ok(recordMove(m, 0, key, 'human'))
      const event = m.record.events.at(-1)
      assert.ok(!event.after && !event.before.answer)
      assert.ok(recordMove(m, 1, key, 'human'))
      assert.equal(event.after.answer, key)
      if (['scale', 'sum', 'cubes', 'difference', 'magic', 'tower', 'mirror'].includes(game))
        assert.ok(lesson(game, event))
      if (game === 'flags') assert.ok(existsSync('public' + signal(event.before.cells[0]).file))
    }
    const exported = [...decisions(completeRecord('r', m, users))]
    assert.equal(exported.length, 5)
    assert.ok(exported.every((d) => !d.observation.answer && !d.answer && d.scoreAfter[0] > 0))
  }
})
test('Every supplied signal has a portable visual asset and a description', () => {
  for (const flag of Array.from('🇰🇷🇬🇭🇱🇻🇳🇵🇹🇭🇪🇪🇩🇰🇱🇷🇸🇮🇸🇰🇮🇩🇵🇱🇸🇬🇧🇪🇮🇪🇮🇹🇨🇦🇵🇪'.matchAll(/../gu), (m) => m[0])) {
    const item = signal(flag)
    assert.ok(item.description && existsSync('public' + item.file))
  }
  assert.equal(signal('unknown'), null)
})
