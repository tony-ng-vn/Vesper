// Replay the same actual placements on the full-board rule and early draw.
// The dealer and the two seats use the streams from closing-study.js.
import assert from 'node:assert/strict'
import { start, play, view } from '../server/games.js'
import { decide } from '../server/bots.js'
import { openFive } from '../public/deduction.js'
import { keyed } from './bot-tools.js'

const seed = 241214
const initial = Math.random

// Independently list every possible result at a short ending. This uses
// only the full-board dealer, which has no early draw or window search.
function canWin(s, n) {
  if (s.over) return s.winner !== -1
  let won = false
  for (const { id } of view(s, s.turn).actions) {
    const child = structuredClone(s)
    assert(play(child, child.turn, id))
    if (canWin(child, n)) won = true
  }
  assert.equal(Boolean(openFive(s.b, n, s.turn)), won)
  return won
}

function sample(game, skill, trial) {
  const stream = (rev, channel) => keyed([seed, game, trial, rev, channel])
  Math.random = stream(-1, 'deal')
  const s = start(game)
  const old = structuredClone(s)
  delete old.earlyDraw
  while (!old.over) {
    const { rev, turn } = old
    const v = view(old, turn)
    if (v.actions.length === 4) canWin(old, v.cols)
    if (!s.over) {
      const { previousRules, ...shown } = v
      assert(previousRules)
      assert.deepEqual(view(s, turn), shown)
    }
    Math.random = stream(rev, turn)
    const choice = decide(v, skill, old.recalled)
    Math.random = stream(rev, 'deal')
    assert(play(old, turn, choice))
    if (!s.over) assert(play(s, turn, choice))
  }
  assert.equal(s.winner, old.winner)
  if (old.winner !== -1) assert.equal(old.rev, s.rev)
  return {
    draw: s.winner === -1,
    old: old.rev,
    now: s.rev,
    differentScores: old.score.some((p, i) => p !== s.score[i]),
  }
}

try {
  for (const game of ['five', 'blind'])
    for (const skill of ['house', 'expert']) {
      const rows = Array.from({ length: 64 }, (_, i) => sample(game, skill, i))
      const total = (key) => rows.reduce((sum, item) => sum + item[key], 0)
      console.log(
        JSON.stringify({
          game,
          skill,
          seed,
          matches: rows.length,
          draws: total('draw'),
          original: total('old'),
          revised: total('now'),
          mostRemoved: Math.max(...rows.map((r) => r.old - r.now)),
          differentScores: total('differentScores'),
        }),
      )
    }
} finally {
  Math.random = initial
}
