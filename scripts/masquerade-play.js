// Paired synthetic deals. Each player changes seats. The dealer and
// policies consume independent streams even when a policy draws extra.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { start, view, play } from '../server/games.js'
import { decide } from '../server/bots.js'
import { best } from '../server/bots-common.js'
import { sample } from '../server/bots-mix.js'
import { sealWeights } from '../server/bots-veil.js'
import { historicalCounter } from './masquerade.js'
import { keyed, options } from './bot-tools.js'

// Frozen 7fe15bf. Only the opposing locks in rounds with the same roles
// matter. It never sees a pending lock, hidden seal or message.
export function original(v, prior) {
  const spy = v.round % 2 === v.seat
  const answers = prior.filter((_, j) => (j + 1) % 2 === v.round % 2).map((m) => m[1 - v.seat])
  if (v.declaration != null && Math.random() < 0.92) return String(v.declaration)
  return String(best([0, 1, 2], (k) => (spy ? -1 : 1) * answers.filter((x) => x === k).length, 1.35))
}

function match(seed, deal, seat, mask, player, rival) {
  const stream = (k) => keyed(['veil', seed, deal, k])
  const old = Math.random
  try {
    const dealer = stream('dealer'),
      policies = [stream(0), stream(1)]
    Math.random = dealer
    const s = start('veil')
    s.botSeats = [0, 1].map((i) => Boolean(mask & (1 << i)))
    while (!s.over) {
      for (const i of [0, 1]) {
        const v = view(s, i)
        Math.random = policies[i]
        const policy = i === seat ? player : rival
        const prior = s.recalled || []
        const id = policy(v, prior)
        Math.random = dealer
        assert(play(s, i, id))
      }
    }
    return s.winner === seat ? 1 : s.winner === -1 ? 0.5 : 0
  } finally {
    Math.random = old
  }
}
function summarize(values) {
  const n = values.length
  const mean = values.reduce((a, b) => a + b) / n
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)
  return { mean, half95: 1.96 * Math.sqrt(variance / n) }
}

export function playStudy(seed, count) {
  assert(Number.isSafeInteger(seed) && Number.isSafeInteger(count) && count >= 2)
  const scenarios = []
  const players = {
    original,
    fixed: (v, prior) =>
      String(
        sample(
          sealWeights(
            v,
            prior.map((row) => row.slice(0, 3)),
          ),
        ),
      ),
    expert: (v, prior) => decide(v, 'expert', prior),
  }
  for (const both of [true, false]) {
    const masks = [0, 1].map((i) => (both ? 3 : 1 << i))
    const counters = masks.map((mask, i) => historicalCounter(mask, i))
    const rivals = {
      house: (v, prior) => decide(v, 'house', prior),
      original,
      counter: (v, prior) => counters[1 - v.seat].act(v, prior),
    }
    for (const [rival, opponent] of Object.entries(rivals)) {
      const trials = {}
      const rows = {}
      for (const [name, player] of Object.entries(players)) {
        const points = []
        const bySeat = [
          [0, 0, 0],
          [0, 0, 0],
        ]
        for (let k = 0; k < count; k++) {
          let sum = 0
          for (const seat of [0, 1]) {
            const score = match(seed, k, seat, masks[seat], player, opponent)
            bySeat[seat][2 - 2 * score]++
            sum += score / 2
          }
          points.push(sum)
        }
        rows[name] = { bySeat, ...summarize(points) }
        trials[name] = points
      }
      const effect = (name) => summarize(trials.expert.map((x, i) => x - trials[name][i]))
      scenarios.push({ both, rival, rows, versusOld: effect('original'), versusFixed: effect('fixed') })
    }
  }
  return { seed, count, scenarios }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = options()
  const result = playStudy(Number(args.seed || 903177), Number(args.count || 8192))
  console.log(JSON.stringify(result, null, 2))
}
