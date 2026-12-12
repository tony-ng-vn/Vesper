import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { play, start, view } from '../server/games.js'
import { compile } from '../scripts/doubt-evolve.js'
import { counter, hands } from '../scripts/doubt-game.js'
import { archivePair } from '../scripts/doubt-read.js'

const archive = JSON.parse(readFileSync(new URL('../docs/checks/bluff-lab.json', import.meta.url)))
const rules = [424331, 931553].map((seed) => {
  const r = archive.holdout.results.find((x) => x.seed === seed)
  return compile(r.archive[r.champion])
})
const pair = archivePair(...rules)
const reader = pair.train()

test('A fixed hidden style makes a certain round worth risking', () => {
  const risk = reader.opener.inspect(0, 2),
    safe = reader.opener.inspect(0, 7)
  assert.equal(reader.opening(0), 2)
  assert.equal(risk.wins, 908875380060)
  assert.equal(safe.wins, 896699800548)
  assert.equal(risk.worlds, 432 * 46656 ** 2)
  assert.equal(safe.worlds, risk.worlds)
  assert.equal(Math.round(432 * risk.win), 431)
  assert.equal(Math.round(432 * risk.identified), 408)
  assert.equal(Math.round(432 * safe.identified), 108)
  assert(risk.told < safe.told && risk.score > safe.score)
  const greedy = pair.train(0, 'round')
  const bids = Array.from({ length: 36 }, (_, j) => j + 1)
  assert.deepEqual(
    bids.filter((r) => greedy.opener.inspect(0, r).win === 1),
    [7],
  )
  assert(reader.score > greedy.score && greedy.score > pair.train(0, 'reset').score)
  assert.equal(pair.train(0.5).opening(0), 7)
})

test('Independent redraws erase the advantage of remembering earlier public reveals', () => {
  const fresh = pair.train(1)
  assert.equal(fresh.score, pair.train(1, 'reset').score)
  assert.equal(fresh.opening(0), 7)
  for (const rule of rules) {
    const single = counter(rule)
    const duplicate = archivePair(rule, rule).train()
    assert(Math.abs(single.score - duplicate.score) < 1e-14)
  }
})

test('The same public bids but different revealed rolls change the next response', () => {
  function replay(model, style, roll) {
    const s = start('doubt')
    const choose = model.seat(2)
    s.h = [[1, 1, 1], roll]
    const history = []
    while (s.round === 1) {
      const i = hands.findIndex((h) => h.dice.join() === roll.join())
      const id = s.turn ? String(rules[style][i * 37 + s.claim] || 'check') : choose(view(s, 0))
      history.push(id)
      assert(play(s, s.turn, id))
    }
    assert.deepEqual(history, ['2', '8', '13', 'check'])
    s.h = [
      [2, 3, 4],
      [1, 1, 1],
    ]
    assert.equal(rules[style][0], 7)
    assert(play(s, 1, '7'))
    const v = structuredClone(view(s, 0))
    const action = choose(v)
    assert(play(s, 0, action))
    return { action, view: { ...v, log: [] } }
  }
  const a = replay(reader, 0, [1, 1, 2]),
    b = replay(reader, 1, [2, 2, 3])
  assert.deepEqual(a.view, b.view)
  assert.deepEqual([a.action, b.action], ['check', '10'])
  const forget = pair.train(0, 'reset')
  assert.equal(replay(forget, 0, [1, 1, 2]).action, replay(forget, 1, [2, 2, 3]).action)
})
