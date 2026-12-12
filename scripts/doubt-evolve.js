// Exact paired match points (no simulated sampling) drive evolution.
// Never train against the resident, a tactical script, or test populations.
import { mixture } from '../server/bots-mix.js'
import { stream } from './bot-tools.js'
import { duel, table } from './doubt-game.js'

// Each gene is a score coefficient, never an instruction to bid a
// particular amount. The input is the actor's face counts and public bid.
export const size = 31
export function bid(g, dice, last) {
  const q = Math.ceil(last / 6)
  const f = ((last - 1) % 6) + 1
  const hidden = Math.min(4, Math.max(0, q - dice[f]))
  let best = last ? 4 * g[hidden] + g[5] * q + g[6] * (2 * f - 7) : -Infinity
  let action = 0
  for (let r = last + 1; r <= 36; r++) {
    const count = Math.ceil(r / 6),
      face = ((r - 1) % 6) + 1
    const mine = dice[face]
    const missing = Math.min(4, Math.max(0, count - mine))
    const score =
      4 * (g[6 + count] + g[13 + mine] + g[17 + missing] + (f === face ? g[26 + missing] : 0)) +
      g[22 + mine] * (2 * face - 7)
    if (score > best) {
      best = score
      action = r
    }
  }
  return action
}

// The original seven populations are training inputs. The challenge seeds
// in bluff-lab.js were reserved after the final policy bytes were frozen.
export const seeds = [470791, 881683, 483901, 168743, 615701, 952687, 321907]
export const compile = (genes) => table((counts, last) => bid(genes, counts, last))
export const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const sumProduct = (a, b) => a.reduce((sum, p, i) => sum + p * b[i], 0)
const best = (a, key) => a.reduce((x, y) => (key(x) >= key(y) ? x : y))
function cross(pool, play, steps) {
  const matrix = pool.map(() => Array(pool.length).fill(0.5))
  for (let i = 0; i < pool.length; i++)
    for (let j = 0; j < i; j++) {
      const p = play(pool[i], pool[j])
      matrix[i][j] = p
      matrix[j][i] = 1 - p
    }
  const eq = mixture(matrix, steps)
  const mix = Array.from(eq.policy, (p, i) => (p + eq.opponent[i]) / 2)
  const against = matrix.map((row) => sumProduct(row, mix))
  return { matrix, mix, against, excess: Math.max(...against) - 0.5 }
}
export function triangle(matrix) {
  let edge = 0,
    cycle = []
  for (let i = 0; i < matrix.length; i++)
    for (let j = i + 1; j < matrix.length; j++)
      for (let k = i + 1; k < matrix.length; k++) {
        const min = Math.min(matrix[i][j], matrix[j][k], matrix[k][i]) - 0.5
        if (min > edge) {
          edge = min
          cycle = [i, j, k]
        }
      }
  return { cycle, edge }
}
export function evolve(seed, population = 24, generations = 60) {
  const rng = stream(seed),
    pick = (list) => list[Math.floor(rng() * list.length)]
  const fresh = () => Array.from({ length: size }, () => Math.floor(193 * rng()) - 96)
  function mutate(a, b) {
    const spread = pick([4, 12, 36, 96]),
      rate = pick([0.12, 0.25, 0.55])
    return a.map((x, i) => {
      let y = b && rng() < 0.5 ? b[i] : x
      if (rng() < rate) y += Math.round((rng() + rng() - 1) * spread)
      return Math.max(-255, Math.min(255, y))
    })
  }
  let id = 0,
    pairs = 0
  const archive = [],
    history = []
  function create(genes) {
    return { id: id++, genes, bids: compile(genes) }
  }
  let cache = new Map()
  function play(a, b) {
    if (a === b) return 0.5
    if (a.id < b.id) return 1 - play(b, a)
    const key = a.id * idLimit + b.id
    if (!cache.has(key)) {
      cache.set(key, duel(a.bids, b.bids).score)
      pairs++
    }
    return cache.get(key)
  }
  const idLimit = (generations + 1) * population
  let pool = Array.from({ length: population }, () => create(fresh()))
  const founders = pool.slice()
  const stride = Math.max(1, Math.floor(generations / 12))
  for (let g = 0; g <= generations; g++) {
    const field = [...new Set([...pool, ...archive])]
    const { matrix, against } = cross(field, play, 128)
    const ranks = pool
      .map((agent, i) => {
        const row = matrix[i]
        const average = mean(row),
          floor = Math.min(...row)
        return {
          agent,
          average,
          floor,
          reply: against[i],
          fitness: 0.45 * average + 0.35 * against[i] + 0.2 * floor,
        }
      })
      .sort((a, b) => b.fitness - a.fitness)
    const leader = ranks[0],
      reply = best(ranks, (r) => r.reply)
    const elites = [
      ...new Set([leader.agent, ranks[1].agent, reply.agent, best(ranks, (r) => r.floor).agent]),
    ]
    if (g % stride === 0 || g === generations) {
      for (const a of [leader.agent, reply.agent]) if (!archive.includes(a)) archive.push(a)
      history.push({
        g,
        champion: archive.indexOf(leader.agent),
        reply: archive.indexOf(reply.agent),
        mean: leader.average,
        floor: leader.floor,
        founders: mean(founders.map((x) => play(leader.agent, x))),
      })
    }
    if (g === generations) break
    const next = elites.slice()
    while (next.length < population - 1) {
      const parent = pick(ranks.slice(0, Math.ceil(population / 3))).agent
      const other = rng() < 0.35 ? pick(elites) : undefined
      next.push(create(mutate(parent.genes, other?.genes)))
    }
    next.push(create(fresh()))
    pool = next
    // Cache only surviving matchups. Discarded genomes must not accumulate.
    const keep = new Set([...pool, ...archive].map((a) => a.id))
    cache = new Map(
      [...cache].filter(([k]) => keep.has(Math.floor(k / idLimit)) && keep.has(k % idLimit)),
    )
  }
  const { matrix, mix, excess } = cross(archive, play, 4096)
  const champion = history.at(-1).champion
  return {
    seed,
    population,
    generations,
    individuals: id,
    pairs,
    champion,
    history,
    archive: archive.map((a) => a.genes),
    matrix,
    mix,
    excess,
    ...triangle(matrix),
  }
}
