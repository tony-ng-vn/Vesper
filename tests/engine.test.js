import { test } from 'node:test'
import assert from 'node:assert/strict'
import { games, bot, view, active, play, start, pick } from '../server/games.js'
import { tables, route } from '../public/plan.js'
import { solveSeven, withRandom } from './fixtures.js'
import { keyed } from '../scripts/bot-tools.js'

test('all registered games and hidden vault reachable', () => {
  for (let id in games)
    assert.ok(
      tables.some((t) => t.id === id),
      id,
    )
  for (let t of tables) assert.ok(route({ x: 0, z: 7 }, t, t.radius + 1.54, true).length, t.id)
})
for (let id in games)
  test('legal games terminate / ' + id, () =>
    withRandom(keyed([process.env.VESPER_TEST_SEED || '20261212', id]), () => {
      for (let run = 0; run < 10; run++) {
        let s = start(id)
        for (let j = 0; j < 560 && !s.over; j++) {
          let i = active(s, 0) ? 0 : 1
          assert.ok(active(s, i))
          let data = view(s, i)
          if (!data.actions.length) assert.fail(JSON.stringify(s))
          let a =
            id === 'seven'
              ? solveSeven(s)
              : run % 2 === 0
                ? bot(s, i)
                : pick(
                    data.actions.filter(
                      (a) =>
                        a.id !== 'back' && a.id !== 'undo' && a.id !== 'reset' && a.id !== 'shuffle',
                    ),
                  ).id
          if (!play(s, i, a)) assert.fail(JSON.stringify({ a, s }))
        }
        if (!s.over) assert.fail(JSON.stringify(s))
        assert.ok([-1, 0, 1].includes(s.winner))
        assert.ok(s.score.every(Number.isFinite))
      }
    }),
  )
test('sealed moves are private, immutable and scored correctly', () => {
  let s = start('crown')
  let before = JSON.stringify(view(s, 1))
  assert.ok(play(s, 0, '7'))
  assert.equal(JSON.stringify(view(s, 1)), before)
  assert.equal(play(s, 0, '1'), false)
  assert.equal(play(s, 1, '9'), false)
  assert.ok(play(s, 1, '3'))
  assert.deepEqual(s.score, [3, 0])
  assert.equal(play(s, 0, '7'), false)
})
test('gomoku and knight tour known results', () => {
  let s = start('five')
  for (let k of [0, 11, 1, 12, 2, 13, 3, 14, 4]) assert.ok(play(s, s.turn, String(k)))
  assert.equal(s.winner, 0)
  assert.equal(s.score[0], 5)
  s = start('tour')
  for (let k of [
    0, 7, 4, 13, 24, 17, 20, 11, 2, 9, 18, 21, 10, 1, 8, 19, 22, 15, 6, 3, 14, 23, 16, 5, 12,
  ])
    assert.ok(play(s, 0, String(k)))
  assert.equal(s.winner, 0)
})
test('Morris allows changing a selection without spending a turn', () => {
  let s = start('mill')
  s.reserve = [0, 0]
  s.b[0] = 0
  s.b[3] = 1
  s.score = [3, 3]
  assert.ok(play(s, 0, '0'))
  assert.ok(play(s, 0, 'back'))
  assert.equal(s.turn, 0)
  assert.equal(s.round, 1)
  assert.equal(s.from, null)
  assert.equal(s.b[0], 0)
})
