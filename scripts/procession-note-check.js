// Independent replay of the counter against the earlier report rule and
// today's ordinary player. Play one exact decision tree per strategy.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { start, play, view, playBot } from '../server/games.js'
import { studyChoice } from './twelve-20261212.js'
const board = JSON.parse(readFileSync(new URL('../docs/checks/procession-note.json', import.meta.url)))
const ticks = [100, 200, 600, 1200]
let roll
function replay({ name, cards }, line) {
  const plan = { name, game: 'stairs', facts: cards }
  const cache = new Map()
  let decisions = 0
  // All the remaining subject ranks follow in ascending order. Keep
  // every possible resident order. After an adaptive opening, both
  // hands and the score difference matter for the remaining pairings.
  function finish(s) {
    if (s.over) return s.winner === 1 ? 2 : s.winner === 0 ? 0 : 1
    const key = s.hands.map((h) => h.join('')).join('/') + '/' + (s.score[1] - s.score[0])
    if (cache.has(key)) return cache.get(key)
    let points = 0
    for (const y of s.hands[0]) {
      const t = structuredClone(s)
      assert(play(t, 0, String(y)) && play(t, 1, String(s.hands[1][0])))
      points += finish(t)
    }
    cache.set(key, points)
    return points
  }
  function playFour(s, index = 0) {
    const i = s.round - 1
    if (i === 4) return finish(s)
    const v = view(s, 0)
    const card = typeof line[i] === 'string' ? line[i][index] : String(line[i])
    assert(play(s, 1, card))
    assert.deepEqual(view(s, 0), v)
    const counts = new Int32Array(9)
    for (let j = 0; j < ticks[i]; j++) {
      roll = (j + 0.5) / ticks[i]
      const action = studyChoice(v, s.recalled || [], plan)
      counts[action ?? 0]++
    }
    decisions++
    const n = v.actions.length
    let sum = 0
    for (let j = 0; j < n; j++) {
      const t = structuredClone(s)
      roll = (j + 0.5) / n
      assert(playBot(t, 0))
      const y = t.ruling.shown[0]
      assert.equal(String(y), v.actions[j].id)
      sum += (counts[0] + n * counts[y]) * playFour(t, index * n + j)
    }
    return sum
  }
  const s = start('stairs')
  s.skill = 'expert'
  const score = playFour(s)
  assert.equal(decisions, 401)
  return score
}
const ordinary = Math.random
try {
  Math.random = () => roll
  for (const c of board.cases) {
    const fixed = replay(c, c.four.fixed.line)
    const repeat = replay(c, c.cards)
    const adaptive = replay(c, c.four.adaptive.responses)
    assert.equal(fixed, c.four.fixed.points)
    assert.equal(repeat / c.four.total, c.four.repeat)
    assert.equal(adaptive, c.four.adaptive.points)
    console.log(c.name, { fixed, repeat, adaptive, total: c.four.total })
  }
} finally {
  Math.random = ordinary
}
