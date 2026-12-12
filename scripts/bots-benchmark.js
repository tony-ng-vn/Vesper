// Local simulation only. The policy RNGs and the game's deals run on three
// separate streams, so thinking harder never changes the next die or card.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { start, view, play, catalog, active, pick } from '../server/games.js'
import { decide } from '../server/bots.js'

const args = Object.fromEntries(process.argv.slice(2).map((s) => s.replace(/^--/, '').split('=')))
const skill = args.skill ?? 'expert',
  rival = args.vs ?? 'relaxed',
  pairs = Number(args.pairs ?? 16)
const seed = Number(args.seed ?? 17417)
assert.ok(['relaxed', 'house', 'expert'].includes(skill))
assert.ok(['relaxed', 'house', 'expert', 'random', 'legacy'].includes(rival))
assert.ok(Number.isSafeInteger(pairs) && pairs > 0 && Number.isInteger(seed))
const legacy =
  rival === 'legacy' ? await import(pathToFileURL(resolve(args.source, 'server/games.js'))) : null
const games = catalog().filter(
  (g) => !g.solo && !g.coop && (!args.games || args.games.split(',').includes(g.id)),
)
assert.ok(games.length)
const output = { skill, rival, pairs, seed, games: [] }
const timings = []
function stream(seed) {
  let n = seed | 0
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) | 0
    return (n >>> 0) / 4294967296
  }
}
const initialRandom = Math.random
const now = () => performance.now() * 1000
try {
  for (const g of games) {
    let pairedScores = ''
    let won = 0,
      lost = 0,
      drawn = 0,
      decisions = 0,
      total = 0,
      latencies = []
    const nameSeed = [...g.id].reduce((t, c) => Math.imul(t, 31) + c.charCodeAt(0), seed)
    for (let trial = 0; trial < pairs; trial++) {
      const before = 2 * won + drawn
      const scenario = nameSeed ^ Math.imul(trial, 0x9e3779b1)
      for (const seat of [0, 1]) {
        const deal = stream(scenario),
          policy = [stream(scenario ^ 0x1b4d3143), stream(scenario ^ 0xdf2275c1)]
        Math.random = deal
        const s = start(g.id, ['Mara', 'Silas'])
        if (g.id === 'veil') s.botSeats = [true, true]
        let steps = 0
        while (!s.over) {
          assert.ok(++steps < 750, g.id)
          const i = active(s, 0) ? 0 : 1
          const v = view(s, i),
            mode = i === seat ? skill : rival
          Math.random = policy[i]
          let choice
          if (mode === 'random') choice = pick(v.actions.filter((a) => a.id !== 'back')).id
          else if (mode === 'legacy') choice = legacy.bot(s, i)
          else {
            const t = now()
            choice = decide(v, mode, s.recalled, s.id === 'pact' ? s.history : undefined)
            const elapsed = Math.round(now() - t)
            if (i === seat) {
              decisions++
              total += elapsed
              latencies.push(elapsed)
              timings.push(elapsed)
            }
          }
          Math.random = deal
          if (!play(s, i, choice))
            throw new Error('Illegal move ' + JSON.stringify({ id: g.id, trial, seat, i, v, choice }))
        }
        if (s.winner === seat) won++
        else if (s.winner === -1) drawn++
        else lost++
      }
      if (args.paired) pairedScores += 2 * won + drawn - before
    }
    latencies.sort((a, b) => a - b)
    const avg = Math.round(total / decisions),
      p95 = latencies[Math.ceil(decisions * 0.95) - 1],
      peak = latencies.at(-1)
    const score = (100 * (won + drawn / 2)) / (pairs * 2)
    const data = {
      id: g.id,
      ...(args.paired ? { pairedScores } : {}),
      won,
      drawn,
      lost,
      score,
      decisions,
      meanMicroseconds: avg,
      p95Microseconds: p95,
      peakMicroseconds: peak,
    }
    output.games.push(data)
    console.log(
      g.id.padEnd(15),
      (score.toFixed(1) + '%').padStart(7),
      String(won).padStart(4),
      String(drawn).padStart(4),
      String(lost).padStart(4),
      avg,
      p95,
      peak,
    )
    if (args.output) writeFileSync(args.output, JSON.stringify(output, null, 2) + '\n')
  }
} finally {
  Math.random = initialRandom
}
const wins = output.games.reduce((n, g) => n + g.won, 0)
const draws = output.games.reduce((n, g) => n + g.drawn, 0)
const rounds = games.length * pairs * 2
timings.sort((a, b) => a - b)
const percentile = (q) => timings[Math.ceil(timings.length * q) - 1]
output.summary = {
  matches: rounds,
  wins,
  draws,
  losses: rounds - wins - draws,
  score: (100 * (wins + draws / 2)) / rounds,
  decisions: timings.length,
  meanMicroseconds: Math.round(timings.reduce((a, b) => a + b, 0) / timings.length),
  medianMicroseconds: percentile(0.5),
  p95Microseconds: percentile(0.95),
  p99Microseconds: percentile(0.99),
  peakMicroseconds: timings.at(-1),
}
if (args.output) writeFileSync(args.output, JSON.stringify(output, null, 2) + '\n')
console.log(
  games.length,
  'rulesets',
  rounds,
  'matches',
  wins,
  'won',
  draws,
  'drawn',
  rounds - wins - draws,
  'lost',
  ((100 * (wins + draws / 2)) / rounds).toFixed(2) + '%',
)
