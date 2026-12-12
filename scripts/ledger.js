// Solve a revealed Ledger board by winner, with two busts a draw.
// node scripts/ledger.js --count=64 --seed=241213
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { start, view, play } from '../server/games.js'
import { decide } from '../server/bots.js'
import { keyed, options } from './bot-tools.js'
import { ledgerMoves } from '../public/ledger.js'

export function ledgerChoices(v) {
  const result = ledgerMoves(
    v.cells.map((c) => c.text),
    v.actions.map((a) => +a.id),
    v.score,
    v.seat,
    v.round,
  )
  assert(result)
  return { ...result, choices: result.choices.map((move) => ({ ...move, id: String(move.id) })) }
}

export function ledgerStudy(count, seed) {
  assert(Number.isSafeInteger(seed) && Number.isSafeInteger(count) && count > 0)
  const saved = Math.random
  const outcomes = [0, 0, 0],
    expert = [0, 0, 0]
  let example,
    misses = 0,
    nodes = 0,
    maximum = 0
  try {
    for (let trial = 0; trial < count; trial++) {
      Math.random = keyed([seed, 'ledger', trial, 'deal'])
      const s = start('ledger', ['North', 'South'])
      const opening = view(s, 0)
      const solution = ledgerChoices(opening)
      Math.random = keyed([seed, 'ledger', trial, 'a'])
      const plan = decide(opening, 'expert')
      const selected = solution.choices.find((a) => a.id === plan)
      assert(selected)
      outcomes[1 - solution.best]++
      expert[1 - selected.score]++
      nodes += solution.nodes
      maximum = Math.max(maximum, solution.nodes)
      const line = []
      let next = solution
      while (!s.over) {
        assert.equal(next.best, s.turn ? 0 - solution.best : solution.best)
        const move = next.choices.find((a) => a.score === next.best)
        line.push(+move.id)
        assert(play(s, s.turn, move.id))
        if (!s.over) next = ledgerChoices(view(s, s.turn))
      }
      assert.equal(s.winner, solution.best === 1 ? 0 : solution.best === 0 ? -1 : 1)
      if (selected.score < solution.best) {
        misses++
        example ??= {
          trial,
          board: opening.cells.map((c) => Number(c.text)),
          selected,
          best: solution.best,
          line,
          score: s.score,
        }
      }
    }
  } finally {
    Math.random = saved
  }
  return { count, seed, outcomes, expert, misses, nodes, maximum, example }
}

// Replay each deal both ways against House. The two results on one
// board form one paired observation for uncertainty calculations.
export function ledgerPlay(count, seed) {
  assert(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(seed))
  const saved = Math.random
  const seats = [
    [0, 0, 0],
    [0, 0, 0],
  ]
  let points = 0,
    squares = 0
  try {
    for (let trial = 0; trial < count; trial++) {
      let pair = 0
      for (const expert of [0, 1]) {
        const stream = (role) => keyed([seed, 'ledger', trial, role])
        Math.random = stream('deal')
        const s = start('ledger', ['North', 'South'])
        const rolls = [stream('a'), stream('b')]
        while (!s.over) {
          Math.random = rolls[s.turn]
          const id = decide(view(s, s.turn), s.turn === expert ? 'expert' : 'house')
          assert(play(s, s.turn, id))
        }
        const value = s.winner === expert ? 1 : s.winner === -1 ? 0.5 : 0
        seats[expert][2 - 2 * value]++
        pair += value / 2
      }
      points += pair
      squares += pair * pair
    }
  } finally {
    Math.random = saved
  }
  const mean = points / count
  const se = count > 1 ? Math.sqrt((squares - count * mean * mean) / (count * (count - 1))) : null
  return { count, seed, seats, mean, se }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = options()
  const run = args.play ? ledgerPlay : ledgerStudy
  console.log(run(Number(args.count ?? 64), Number(args.seed ?? 241213)))
}
