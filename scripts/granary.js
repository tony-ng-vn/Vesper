// Finite-horizon negamax for The Granary. Every evaluation is a future
// harvest margin. Search limits give an explicit unresolved board.
// node scripts/granary.js --count=8 --seed=241213 --limit=2000000
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { start, view, play } from '../server/games.js'
import { decide } from '../server/bots.js'
import { keyed, options } from './bot-tools.js'

const perimeter = [0, 1, 2, 3, 7, 11, 15, 14, 13, 12, 8, 4]
const sum = (xs) => xs.reduce((a, b) => a + b, 0)

export function harvestChoices(v, limit = 2000000) {
  const pits = perimeter.map((k) => Number(v.cells[k].text))
  const total = sum(pits)
  const paired = !!v.harvestPick
  const turn = paired ? 2 * (v.round - 1) + v.harvestPick : v.round
  const moves = 13 - turn
  const lead = v.score[v.seat] - v.score[1 - v.seat]
  const remaining = Array.from({ length: moves + 1 }, () => new Map())
  const cutoff = Symbol()
  let nodes = 0,
    stored = 0
  // Restore even a full-lap return to the starting pit before exploring
  // another move. Passing into the opponent's viewpoint reverses bounds.
  function pick(k, left, margin, alpha, beta) {
    const seeds = pits[k]
    pits[k] = 0
    for (let t = 1; t <= seeds; t++) pits[(k + t) % 12]++
    const last = (k + seeds) % 12
    const harvest = pits[last]
    pits[last] = 0
    const again = paired && left % 2 === 1 && margin + harvest <= 0
    const value =
      left === 1
        ? harvest
        : again
          ? harvest + solve(left - 1, margin + harvest, alpha - harvest, beta - harvest)
          : harvest - solve(left - 1, -margin - harvest, harvest - beta, harvest - alpha)
    pits[last] = harvest
    for (let t = 1; t <= seeds; t++) pits[(k + t) % 12]--
    pits[k] = seeds
    return value
  }
  function solve(left, margin, alpha, beta) {
    if (++nodes > limit) throw cutoff
    // A byte per pit is enough even if every seed gathers in one pit.
    // The lead determines who opens the next two-turn round.
    const memo = remaining[left]
    const key = String.fromCharCode(paired ? margin + 48 : 0, ...pits)
    const remembered = memo.get(key)
    if (remembered !== undefined) return remembered
    const originalAlpha = alpha
    let best = -Infinity
    const ranked = []
    for (let k = 0; k < 12; k++)
      if (pits[k]) {
        const last = (k + pits[k]) % 12
        const immediate = (last === k ? 0 : pits[last]) + Math.ceil(pits[k] / 12)
        if (left === 1) best = Math.max(best, immediate)
        else ranked.push(immediate * 16 + k)
      }
    if (left > 1) {
      ranked.sort((a, b) => b - a)
      for (const priority of ranked) {
        const value = pick(priority % 16, left, margin, alpha, beta)
        if (value > best) best = value
        if (best >= beta) return best
        alpha = Math.max(alpha, best)
      }
    }
    if (best === -Infinity) return 0
    // Store exact results only and keep the cache independent of search
    // depth and memory pressure. An omitted entry can always be recomputed.
    if (best > originalAlpha && best < beta && stored < 250000) {
      memo.set(key, best)
      stored++
    }
    return best
  }
  try {
    const choices = v.actions.map(({ id }) => ({
      id,
      net: pick(perimeter.indexOf(+id), moves, lead, -total - 1, total + 1),
    }))
    assert.equal(sum(pits), total)
    return { nodes, stored, choices, best: Math.max(...choices.map((c) => c.net)) }
  } catch (error) {
    if (error !== cutoff) throw error
    return { nodes, stored, capped: true }
  }
}

export function harvestStudy(count, seed, limit, legacy = false, program) {
  assert(
    Number.isSafeInteger(count) &&
      count > 0 &&
      Number.isSafeInteger(seed) &&
      Number.isSafeInteger(limit) &&
      limit > 0,
  )
  const saved = Math.random
  let nodes = 0,
    misses = 0,
    example
  const outcomes = [0, 0, 0],
    capped = [],
    cases = []
  try {
    for (let trial = 0; trial < count; trial++) {
      Math.random = keyed([seed, 'sow', trial, 'deal'])
      const s = start('sow', ['North', 'South'])
      if (legacy) delete s.harvestPick
      const total = sum(s.b)
      const opening = view(s, 0)
      const solution = harvestChoices(opening, limit)
      nodes += solution.nodes
      if (solution.capped) {
        capped.push(trial)
        continue
      }
      if (program) cases.push([s.b.join(''), solution.best])
      Math.random = keyed([seed, 'sow', trial, 'a'])
      const proposed = decide(opening, 'expert')
      const chosen = solution.choices.find((a) => a.id === proposed)
      assert(chosen)
      outcomes[1 - Math.sign(solution.best)]++
      const line = []
      let next = solution
      while (!s.over) {
        assert(!next.capped)
        assert.equal(s.score[0] - s.score[1] + (s.turn ? 0 - next.best : next.best), solution.best)
        const move = next.choices.find((a) => a.net === next.best)
        line.push(+move.id)
        assert(play(s, s.turn, move.id))
        assert.equal(sum(s.score) + sum(s.b), total)
        if (!s.over) next = harvestChoices(view(s, s.turn), limit)
      }
      assert.equal(s.score[0] - s.score[1], solution.best)
      if (Math.sign(chosen.net) < Math.sign(solution.best)) {
        misses++
        example ??= {
          trial,
          board: perimeter.map((k) => +opening.cells[k].text),
          chosen,
          best: solution.best,
          line,
          score: s.score,
        }
      }
    }
  } finally {
    Math.random = saved
  }
  if (program) {
    assert.equal(cases.length, count, 'raise the node limit before comparing the full sample')
    const input = cases.map(([digits]) => digits).join('\n') + '\n'
    const scan = spawnSync(program, ['--boards', legacy ? 'ABABABABABAB' : 'trailing'], {
      input,
      encoding: 'utf8',
    })
    if (scan.error) throw scan.error
    assert.equal(scan.status, 0, scan.stderr)
    assert.deepEqual(
      scan.stdout.trim().split('\n'),
      cases.map((row) => row.join(' ')),
    )
  }
  return {
    count,
    seed,
    legacy,
    limit,
    outcomes,
    capped,
    misses,
    nodes,
    example,
    ...(program ? { verified: cases.length } : {}),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = options()
  console.log(
    harvestStudy(
      Number(args.count ?? 8),
      Number(args.seed ?? 241213),
      Number(args.limit ?? 2000000),
      args.legacy === '1',
      args.program,
    ),
  )
}
