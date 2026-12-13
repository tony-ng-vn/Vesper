// Replay five public sales, then ask the dealer which last offers win
// against every reply. Exclude positions where the choice cannot matter.
import assert from 'node:assert/strict'
import { start, play, view, bot } from '../server/games.js'
import { stream, options } from './bot-tools.js'

const opt = options()
const first = Number(opt.seed || 10137),
  count = Number(opt.count || 2500)
assert(Number.isInteger(first) && Number.isInteger(count) && count > 0)

function position(seed, rival) {
  Math.random = stream(seed)
  const s = start('bound')
  for (let k = 0; k < 5; k++) {
    const choose = (i) => Math.floor(Math.random() * Math.min(s.coins[i] + 1, 5))
    const a = choose(0),
      b = rival === 'random' ? choose(1) : Math.min(s.coins[1], rival)
    assert(play(s, 0, String(a)) && play(s, 1, String(b)))
  }
  return s
}
function guaranteed(s) {
  const replies = view(s, 1).actions
  return view(s, 0)
    .actions.filter(({ id }) =>
      replies.every((reply) => {
        const end = structuredClone(s)
        assert(play(end, 0, id) && play(end, 1, reply.id) && end.over)
        return end.winner === 0
      }),
    )
    .map((a) => a.id)
}
const before = Math.random
try {
  for (const rival of ['random', 0, 1]) {
    const misses = { expert: 0, house: 0, relaxed: 0 }
    let decisions = 0,
      example
    for (let seed = first; seed < first + count; seed++) {
      const s = position(seed, rival)
      const wins = guaranteed(s)
      if (!wins.length || wins.length === view(s, 0).actions.length) continue
      decisions++
      for (const skill of Object.keys(misses)) {
        for (const roll of [0.001, 0.1, 0.35, 0.55, 0.9, 0.999]) {
          Math.random = () => roll
          const choice = bot(s, 0, skill)
          if (wins.includes(choice)) continue
          misses[skill]++
          example ??= { seed, skill, roll, choice, wins }
          break
        }
      }
    }
    console.log(JSON.stringify({ first, count, rival, decisions, misses, example }))
    if (example) process.exitCode = 1
  }
} finally {
  Math.random = before
}
