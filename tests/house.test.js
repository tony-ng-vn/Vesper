import { test } from 'node:test'
import assert from 'node:assert/strict'
import { games, catalog, start, view, play, bot, shuffle, seq } from '../server/games.js'
import { table, setting, clear, route, residents, room, rooms, traversable } from '../public/plan.js'
import { exchangeRank } from '../public/review.js'
import { recordMove, beginRecord, completeRecord, playerRecord } from '../server/records.js'

test('One Vesper house has three populated seasons, reachable tables and guides', () => {
  const journeys = catalog()
  assert.equal(journeys.length, 61)
  assert.equal(rooms.length, 21)
  const garden = { x: 0, z: 80.8 }
  assert.deepEqual([...new Set(journeys.map((g) => g.setting.season))].sort(), [1, 2, 3])
  for (const g of journeys) {
    assert.deepEqual(g.setting, setting(g.id))
    assert.equal(g.setting.world, 'Vesper')
    const t = table(g.id)
    assert.equal(room(t.room).name, g.setting.room)
    const path = route(garden, t, t.radius + 1.54, true)
    assert.ok(path.length, g.name)
    for (const [k, q] of path.entries()) assert.ok(traversable(path[k - 1] || garden, q, true))
  }
  for (const r of residents.slice(8)) assert.ok(clear(r.x, r.z), r.name)
  assert.ok(traversable(garden, { x: 0, z: 37 }))
  for (const p of [
    [5.85, 71.4],
    [-6, 77.15],
    [3.8, 66],
    [-7.6, 48],
    [7.6, 53.926],
    [3.25, 59.5],
    [33.6, 57.5],
  ])
    assert.equal(clear(...p), false)
})
test('Every proposed rank exchange matches a complete server replay for two and eight seats', () => {
  for (const n of [2, 8])
    for (let trial = 0; trial < 12; trial++) {
      const ids = seq(n, (i) => 'a' + i)
      const users = Object.fromEntries(ids.map((id) => [id, {}]))
      const m = { s: start('crown', ids), ids, human: true }
      const hands = ids.map(() => shuffle(seq(7, (k) => String(k + 1))))
      m.record = beginRecord(m, users)
      const snapshot = structuredClone(m.s)
      for (let turn = 0; turn < 7; turn++)
        for (let seat = 0; seat < n; seat++) assert.ok(recordMove(m, seat, hands[seat][turn], 'human'))
      const row = completeRecord('match', m, users)
      for (const seat of [0, n - 1]) {
        const record = playerRecord(row, ids[seat])
        const original = JSON.stringify(record)
        for (let a = 0; a < 7; a++) {
          assert.equal(exchangeRank(record, a, hands[seat][a]), undefined)
          for (let b = a + 1; b < 7; b++) {
            const expected = structuredClone(snapshot)
            for (let j = 0; j < 7; j++)
              for (let k = 0; k < n; k++) {
                const r = k !== seat ? j : j === a ? b : j === b ? a : j
                assert.ok(play(expected, k, hands[k][r]))
              }
            const actual = exchangeRank(record, a, hands[seat][b])
            assert.equal(actual.winner, expected.winner)
            assert.deepEqual(actual.score, expected.score)
          }
        }
        assert.equal(JSON.stringify(record), original)
      }
    }
})
