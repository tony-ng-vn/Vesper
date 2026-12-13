import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, view, play, bot } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'
import { atRoll, seeded } from './fixtures.js'

function bids(s, a, b) {
  const before = view(s, 1)
  assert.ok(play(s, 0, String(a)))
  assert.deepEqual(view(s, 1), before)
  assert.ok(play(s, 1, String(b)))
}

test('Gold Standard reconciles every bid pair and both purses after a sealed reload', () => {
  for (const size of [4, 6, 8])
    for (let a = 0; a <= 4; a++)
      for (let b = 0; b <= 4; b++) {
        let s = start('bound')
        assert.deepEqual(s.score, [12, 12])
        s.lots[0] = [2, size]
        const before = view(s, 1)
        assert.equal(play(s, 1, '5'), false)
        assert.ok(play(s, 0, String(a)))
        s = JSON.parse(JSON.stringify(s))
        assert.equal(view(s, 0).sealed, String(a))
        assert.deepEqual(view(s, 1), before)
        assert.ok(play(s, 1, String(b)))
        const half = size / 2
        const left = half * (1 + Math.sign(a - b))
        assert.deepEqual(s.cache, [
          [0, 0, left],
          [0, 0, size - left],
        ])
        assert.deepEqual(
          s.coins,
          a === b ? [12 - a, 12 - b] : [12 - Math.max(a - b, 0), 12 - Math.max(b - a, 0)],
        )
        assert.deepEqual(s.score, s.coins)
        assert.deepEqual(s.recalled, [[a, b]])
      }
})
test('The narrated six-sale example balances and a personal review can compare the tied price', () => {
  const m = { s: start('bound'), ids: ['left', 'right'] },
    users = { left: {}, right: {} }
  m.s.lots = [
    [0, 4],
    [1, 6],
    [2, 6],
    [0, 4],
    [1, 4],
    [2, 4],
  ]
  m.record = beginRecord(m, users)
  for (const [a, b] of [
    [3, 2],
    [2, 2],
    [4, 0],
    [0, 1],
    [0, 1],
    [0, 1],
  ]) {
    assert.ok(recordMove(m, 1, String(b), 'human'))
    assert.ok(recordMove(m, 0, String(a), 'human'))
  }
  assert.ok(m.s.over)
  assert.deepEqual(m.s.cache[0], [4, 3, 6])
  assert.equal(m.s.coins[0], 5)
  assert.equal(m.s.score[0], 11)
  assert.match(m.s.log.at(-1), /R4.*Ivory won 3–2 for 1 coin$/)
  assert.match(m.s.log.at(-2), /B6.*Split 3 each for 2 coins$/)
  assert.ok(view(m.s, 0).strip.every((c) => c.done && !c.lit))
  const r = playerRecord(completeRecord('t', m, users), 'left')
  const e = r.events[1]
  assert.match(coach(r, e), /3 blue for 2/)
  const other = structuredClone(e)
  other.after.note = 'Replaced'
  assert.equal(coach(r, e), coach(r, other))
  assert.equal(coach(r, { ...e, before: { ...e.before, strip: undefined } }), '')
})
test('Equal bids can exhaust both purses without stranding a match and every lot remains accounted for', () => {
  const s = start('bound')
  for (let i = 0; i < 3; i++) bids(s, 4, 4)
  for (let i = 0; i < 3; i++) {
    assert.equal(bot(s, 0, 'expert'), '0')
    assert.equal(play(s, 1, '1'), false)
    bids(s, 0, 0)
  }
  assert.equal(s.over, true)
  assert.equal(s.winner, -1)
  for (let j = 0; j < 3; j++) {
    const total = s.lots.reduce((n, [col, x]) => n + (col === j ? x : 0), 0)
    assert.equal(s.cache[0][j] * 2, total)
    assert.equal(s.cache[1][j] * 2, total)
  }
})
test('Before split lots, equal offers really did discard the lot', () => {
  const s = start('bound')
  delete s.splitLots
  s.lots[0] = [2, 7]
  assert.match(view(s, 0).previousRules, /discard/)
  bids(s, 3, 3)
  assert.deepEqual(s.cache, [
    [0, 0, 0],
    [0, 0, 0],
  ])
  bids(s, 3, 2)
  assert.deepEqual(s.coins, [9, 12])
})
test('A rival’s secret bid cannot affect the decision, including after a split', () => {
  const s = start('bound')
  s.lots = [
    [0, 6],
    [1, 6],
    [2, 6],
    [1, 6],
    [2, 6],
    [0, 4],
  ]
  bids(s, 2, 2)
  bids(s, 4, 1)
  const action = () => atRoll(0.49, () => bot(s, 0, 'expert'))
  const next = action()
  assert.ok(play(s, 1, '4'))
  assert.equal(action(), next)
  s.cache[1] = [99, 99, 99]
  assert.equal(action(), next)
})
test('Independent Expert seats can break the six-discard mirror on a range of deals', () => {
  seeded(49933, () => {
    let decided = 0,
      complete = 0
    for (let i = 0; i < 20; i++) {
      const s = start('bound')
      assert.ok(s.lots.every(([, n]) => [4, 6, 8].includes(n)))
      while (!s.over) bids(s, bot(s, 0, 'expert'), bot(s, 1, 'expert'))
      if (s.winner !== -1) decided++
      if (s.cache.some((c) => Math.min(...c) > 0)) complete++
    }
    assert.ok(decided >= 8 && complete >= 10)
  })
})
