// Offline only. Public views drive all decisions in the engine comparisons.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { decide } from '../server/bots.js'
import { raisePolicy } from '../server/bots-doubt.js'
import { start, view, play } from '../server/games.js'
import { options, keyed, hash } from './bot-tools.js'
import { hands, duel, counter, openings } from './doubt-game.js'
import { bid, compile, evolve, mean, seeds, size } from './doubt-evolve.js'
import {
  run,
  experts,
  house,
  num,
  count,
  normalize,
  rank,
  flat,
  oneHot,
  exploit,
} from './doubt-model.js'

const opt = options()
const deals = Number(opt.deals ?? 105671),
  pairs = Number(opt.pairs ?? 4096)
const held = (opt.held || '560477,794371,190747,424331,653159,931553,909287').split(',').map(Number)
assert([deals, pairs, ...held].every(Number.isSafeInteger) && pairs >= 2)
assert(new Set([...seeds, ...held]).size === seeds.length + held.length)
const baseline = opt.reference ? (await import(pathToFileURL(opt.reference))).decide : null
const roster = [
  'Mara',
  'Silas',
  'Edda',
  'Perrin',
  'Sable',
  'Iona',
  'Rook',
  'Noor',
  'Juno',
  'Iris',
  'Mercer',
  'Sol',
]

function stats(samples) {
  const score = mean(samples)
  return { score, se: Math.sqrt(mean(samples.map((p) => (p - score) ** 2)) / (pairs - 1)) }
}

// Match outcomes from direct policy IDs, never the engine's fallback.
// The two seat assignments of the same deal count as a single sample.
function comparison(game, left, right, neutral = false) {
  const wins = [0, 0],
    draws = [0, 0],
    samples = []
  const original = Math.random
  let decisions = 0
  try {
    for (let j = 0; j < pairs; j++) {
      let total = 0
      for (let focal = 0; focal <= 1; focal++) {
        const rng = keyed([deals, game, j, 'deal'])
        const policies = [keyed([deals, game, j, 'left']), keyed([deals, game, j, 'right'])]
        const names = neutral ? ['Ivory', 'Sol'] : [roster[j % 12], roster[(j + 5) % 12]]
        Math.random = rng
        const s = start(game, focal ? names.reverse() : names)
        while (!s.over) {
          const i = s.turn,
            index = i ^ focal
          const v = view(s, i)
          Math.random = policies[index]
          const choice = (index ? right : left)(v, s.recalled)
          Math.random = rng
          assert(v.actions.some((a) => a.id === choice) && play(s, i, choice) && s.rev <= 111)
          decisions++
        }
        if (s.winner === focal) wins[focal]++
        if (s.winner === -1) draws[focal]++
        total += s.winner === -1 ? 0.5 : Number(s.winner === focal)
      }
      samples.push(total / 2)
    }
  } finally {
    Math.random = original
  }
  return { wins, draws, decisions, ...stats(samples), samples }
}

const resident =
  (fn, level = 'expert') =>
  (v, prior) =>
    fn(v, level, prior)
function live(game) {
  const current = resident(decide),
    regular = resident(decide, 'house')
  const { samples, ...versusHouse } = comparison(game, current, regular)
  if (!baseline) return { versusHouse }
  const previous = resident(baseline)
  const { samples: before, ...was } = comparison(game, previous, regular)
  const { samples: direct, ...versusPrevious } = comparison(game, current, previous)
  return { versusHouse, was, change: stats(samples.map((v, i) => v - before[i])), versusPrevious }
}

// Challenge a historical genome in the live engine without retraining.
if (opt.rival) {
  const file = opt.archive || new URL('../docs/checks/bluff-lab.json', import.meta.url)
  const archive = JSON.parse(readFileSync(file, 'utf8'))
  const [seed, index] = opt.rival.split('/').map(Number)
  const record = [...archive.training.results, ...archive.holdout.results].find((r) => r.seed === seed)
  const genes = record?.archive[index ?? record.champion]
  assert(
    genes?.length === size && genes.every((x) => Number.isInteger(x) && Math.abs(x) <= 255),
    'Unknown archived policy',
  )
  const policy = (v) => {
    const count = Array(7).fill(0)
    for (const die of v.strip) count[die.text]++
    const last = 36 - v.actions.filter((a) => a.id !== 'check').length
    return String(bid(genes, count, last) || 'check')
  }
  const { samples, ...result } = comparison('doubt', resident(decide), policy)
  console.log({ seed, index: index ?? record.champion, deals, pairs, ...result })
  process.exit(0)
}

// Read back the actual shipped byte weights, even if a generator changes.
const p = new Float64Array(num)
hands.forEach(({ dice }, i) => {
  for (let s = 0; s < count; s++) {
    const previous = s > 66 ? 0 : s > 36 ? rank[s] - 6 : undefined
    p.set(raisePolicy(dice, rank[s], previous), (i * count + s) * 37)
  }
})
normalize(p, p)

if (opt.counter) {
  const receipt = { deals, pairs }
  for (const [name, model, fn] of [
    ['expert', p, decide],
    ['previous', experts, baseline],
  ]) {
    if (!fn) continue
    const reply = exploit(model, { replay: true })
    const { samples, ...result } = comparison('doubt', reply, resident(fn), true)
    receipt[name] = result
  }
  if (opt.output) writeFileSync(opt.output, JSON.stringify(receipt) + '\n')
  if (opt.verify) assert.deepEqual(receipt, JSON.parse(readFileSync(opt.verify, 'utf8')))
  console.log(receipt)
  process.exit(0)
}

function generation(seed) {
  const result = evolve(seed)
  const { champion, history, archive, mix, excess, matrix, cycle, edge } = result
  const field = archive.map(compile)
  const current = field[champion]
  const rival = flat(oneHot(current))
  const firstMoves = field.map((bids) => hands.map((_, i) => bids[i * 37]))
  return {
    seed,
    individuals: result.individuals,
    comparisons: result.pairs,
    champion,
    distinct: new Set(field.map(hash)).size,
    distinctOpenings: new Set(firstMoves.map(hash)).size,
    dominant: matrix.findIndex((row) => row.every((v) => v >= 0.5) && row.some((v) => v > 0.5)),
    cycle,
    edge,
    edges: cycle.map((a, j) => matrix[a][cycle[(j + 1) % 3]]),
    mix,
    excess,
    report: {
      expert: run(p, rival).score,
      previous: run(experts, rival).score,
      house: run(house, rival).score,
    },
    history,
    archive,
  }
}
function challenge(results) {
  const champions = results.map((r) => compile(r.archive[r.champion]))
  const matrix = champions.map((a) => champions.map((b) => duel(a, b).score))
  const summary = Object.fromEntries(
    ['expert', 'previous', 'house'].map((k) => [k, mean(results.map((r) => r.report[k]))]),
  )
  return { summary, matrix, results }
}
const training = challenge(seeds.map(generation)),
  holdout = challenge(held.map(generation))
const [a, b] = training.results.map((r) => r.archive[r.champion])
const modelA = compile(a),
  modelB = compile(b)
const experiments = {
  pairs,
  deals,
  reference: !!opt.reference,
  training,
  holdout,
  selected: {
    a: counter(modelA),
    b: counter(modelB),
    bAgainstA: duel(modelB, modelA),
    intervention: openings(modelB, modelA),
  },
  model: {
    previousHouse: run(experts, house),
    previousSelf: run(experts, experts),
    previousCounter: exploit(experts),
    expertPrevious: run(p, experts),
    expertHouse: run(p, house),
    expertSelf: run(p, p),
    expertCounter: exploit(p),
  },
  live: { doubt: live('doubt'), claim: live('claim') },
}
// Retain historical genomes for future opponents. Printed output stays short.
const exact = JSON.parse(
  JSON.stringify(experiments, (_, v) => (typeof v === 'number' ? +v.toFixed(9) : v)),
)
if (opt.verify) assert.deepEqual(exact, JSON.parse(readFileSync(opt.verify, 'utf8')))
if (opt.output) writeFileSync(opt.output, JSON.stringify(exact) + '\n')
console.log(exact.holdout.summary, exact.selected.intervention)
console.table(
  Object.entries(exact.live).map(([game, v]) => ({
    game,
    house: v.versusHouse.score,
    delta: v.change?.score,
    previous: v.versusPrevious?.score,
  })),
)
