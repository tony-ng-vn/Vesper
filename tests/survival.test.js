import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSeason, stage, stageGame, resolveStage } from '../server/survival.js'
import { games, seq, pick, start, view, play, bot, active } from '../server/games.js'
test('24 configurations through finals with deterministic reentry', () => {
  for (let count = 3; count <= 8; count++)
    for (let exile of [true, false])
      for (let knockout of [true, false]) {
        let t = createSeason([{ name: 'A', id: 'A' }], {
          count,
          exile,
          knockout,
          playlist: ['dice', 'five', 'seven', 'relay'],
          pieces: 5,
        })
        assert.deepEqual(t.config.playlist, ['dice', 'five'])
        let stages = 0
        while (t.phase !== 'complete') {
          assert.ok(++stages < 48)
          let s = stage(t)
          assert.equal(s.game, stageGame(t))
          assert.ok(games[s.game])
          assert.ok(s.pairs.every((a) => a.length === 2 && a.every(Boolean)))
          if (t.phase === 'main')
            assert.equal(
              new Set(s.pairs.flat().filter((p) => p !== 'keeper')).size,
              t.members.filter((m) => m.alive).length,
            )
          resolveStage(
            t,
            s.pairs.map((ids) => ({ ids, winner: t.phase === 'exile' ? 0 : pick([-1, 0, 1]) })),
          )
        }
        assert.equal(t.winner, t.members.find((m) => m.alive).id)
        assert.equal(t.members.filter((m) => m.alive).length, 1)
        if (exile) assert.ok(t.members.some((m) => m.returned))
        assert.equal(stage(t), null)
      }
})
test('paired duels use distinct private cards, and the public flop is common', () => {
  let s = start('river'),
    a = view(s, 0),
    b = view(s, 1)
  assert.deepEqual(a.strip, b.strip)
  assert.ok(a.actions.every((action) => !b.actions.some((v) => v.label === action.label)))
  for (let v of [a, b])
    for (let key of ['deck', 'hands', 'secret', 'pending', 'answer']) assert.ok(!(key in v))
})
test('turn enforcement and draw limits', () => {
  let s = start('five')
  assert.equal(play(s, 1, '0'), false)
  assert.ok(play(s, 0, '0'))
  assert.equal(play(s, 1, '0'), false)
  let square = start('seven')
  assert.deepEqual(
    [...square.b].sort((a, b) => a - b),
    seq(49, (i) => i + 1),
  )
})
test('edge scoring and final tile in The Last Fence', () => {
  let s = start('fence')
  while (!s.over) assert.ok(play(s, s.turn, bot(s, s.turn)))
  assert.equal(s.score[0] + s.score[1], 9)
})
test('each answer key is selectable in generated questions', () => {
  for (let id of [
    'sum',
    'pyramid',
    'scale',
    'cubes',
    'mirror',
    'rect',
    'tower',
    'flags',
    'word',
    'recall',
    'difference',
    'magic',
  ]) {
    for (let i = 0; i < 12; i++) {
      let s = start(id)
      while (!s.over) {
        let answer = s.answer
        assert.ok(play(s, 0, answer))
        assert.ok(play(s, 1, view(s, 1).actions.find((a) => a.id !== answer).id))
      }
      assert.equal(s.winner, 0)
      assert.deepEqual(s.score, [5, 0])
    }
  }
})
