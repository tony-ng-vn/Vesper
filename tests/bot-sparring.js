// Offline paired policy evaluation. All opponents see only their own legal view
// and the appropriate public recall. Deals, player streams and seats are paired.
// For an existing checkout: --reference=../baseline/server/bots.js
// --trials=24 --games=small,veil --seed=924701 --opponents=house,expert,uniform,pressure
// --output=after.json --compare=before.json
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { start, play, view, catalog, active } from '../server/games.js'
import { decide } from '../server/bots.js'

const opt = Object.fromEntries(process.argv.slice(2).map((x) => x.slice(2).split('=')))
const reference = opt.reference ? (await import(pathToFileURL(opt.reference))).decide : decide
const games = catalog().filter((g) => !opt.games || opt.games.split(',').includes(g.id))
const trials = +(opt.trials || 8),
  seed = +(opt.seed || 924701)
const peers = (opt.opponents || 'house,expert,uniform,pressure').split(',')
const skill = opt.skill || 'expert'
const skillNames = ['expert', 'house', 'relaxed']
assert(Number.isSafeInteger(seed) && Number.isSafeInteger(trials) && trials > 0 && games.length)
assert(
  skillNames.includes(skill) && peers.every((k) => [...skillNames, 'uniform', 'pressure'].includes(k)),
)
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const roster = ['Mara', 'Silas', 'Rook', 'Juno', 'Iris', 'Mercer', 'Noor', 'Edda']
const sum = (a) => a.reduce((x, y) => x + y, 0)
const mean = (a) => sum(a) / a.length
const fmt = (x) => +x.toFixed(4)
function stream(...args) {
  let n = parseInt(hash([seed, ...args]).slice(0, 8), 16)
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) | 0
    return (n >>> 0) / 4294967296
  }
}
const pick = (a) => a[Math.floor(Math.random() * a.length)]
function spar(v, role, prior, lastPair) {
  if (skillNames.includes(role)) return reference(v, role, prior, lastPair)
  const legal = v.actions
    .map((a) => a.id)
    .filter((k) => !['undo', 'back', 'reset', 'shuffle'].includes(k))
  if (role === 'uniform') return pick(legal)
  // Deliberately repetitive, visible tactics. Can the agent adjust?
  switch (v.id) {
    case 'claim':
      return legal.includes('check') ? 'check' : legal[0]
    case 'pact':
      return '1'
    case 'veil':
      return v.declaration == null ? '0' : String(v.declaration)
    case 'small':
      return legal[0]
    case 'stairs':
      return legal[0]
    case 'crown':
      return v.hint.startsWith('Ash') ? legal[0] : legal.at(-1)
    case 'weights':
      return legal.reduce((a, b) =>
        Math.abs(2 * a - v.hint.match(/\d+/)[0]) < Math.abs(2 * b - v.hint.match(/\d+/)[0]) ? a : b,
      )
    case 'doubt':
      return legal.includes('check') ? 'check' : legal[0]
    case 'draw':
    case 'twenty':
    case 'race':
    case 'risk':
      return legal.includes('bank') && sum(v.strip.map((c) => +c.text)) >= (v.id === 'twenty' ? 17 : 8)
        ? 'bank'
        : 'roll'
    default:
      if (v.cols && legal.every((k) => Number.isInteger(+k))) {
        const d = (k) =>
          Math.hypot((k % v.cols) - (v.cols - 1) / 2, Math.floor(k / v.cols) - (v.cols - 1) / 2)
        return legal.reduce((a, b) => (d(a) < d(b) ? a : b))
      }
      return legal.at(-1)
  }
}
function match(g, role, sample, focal) {
  const names = [roster[sample % roster.length], roster[(sample + 1) % roster.length]]
  if (focal) names.reverse()
  const deal = stream(g.id, sample, 'deal')
  const policies = [stream(g.id, sample, 'focus'), stream(g.id, sample, 'rival')]
  Math.random = deal
  const s = start(g.id, names)
  if (s.id === 'veil') s.botSeats = s.names.map((_, i) => i === focal || skillNames.includes(role))
  const trace = []
  let opening
  while (!s.over) {
    assert.ok(trace.length < 750, g.id)
    const i = active(s, 0) ? 0 : 1
    const v = view(s, i)
    assert(v.play && v.actions.length, g.id)
    Math.random = policies[i ^ focal]
    const last = s.id === 'pact' ? s.history : undefined
    const action = i === focal ? decide(v, skill, s.recalled, last) : spar(v, role, s.recalled, last)
    Math.random = deal
    assert.ok(play(s, i, action), JSON.stringify([g.id, role, sample, focal, i, action]))
    if (i === focal) opening ??= action
    trace.push([i, action])
  }
  const target = g.solo || g.coop ? 0 : focal
  return {
    result: s.winner === -1 ? 0.5 : Number(s.winner === target),
    fingerprint: hash([trace, s.score, s.winner]),
    opening,
    n: trace.length,
  }
}
const before = opt.compare ? JSON.parse(readFileSync(opt.compare, 'utf8')) : null
if (before) assert.deepEqual([seed, trials, skill], [before.seed, before.trials, before.skill])
const results = [],
  orig = Math.random
let matches = 0,
  decisions = 0
try {
  for (const g of games) {
    for (const role of g.solo ? ['solo'] : g.coop ? ['expert'] : peers) {
      const samples = [],
        trace = [],
        openings = new Set()
      let wins = 0,
        losses = 0
      for (let j = 0; j < trials; j++) {
        const pair = []
        for (const seat of g.solo ? [0] : [0, 1]) {
          const m = match(g, role, j, seat)
          pair.push(m.result)
          wins += +(m.result === 1)
          losses += +(m.result === 0)
          trace.push(m.fingerprint)
          openings.add(m.opening)
          decisions += m.n
          matches++
        }
        samples.push(mean(pair))
      }
      const score = fmt(mean(samples))
      const row = {
        game: g.id,
        role,
        score,
        wins,
        losses,
        draws: trace.length - wins - losses,
        openings: openings.size,
        distinct: new Set(trace).size,
        hash: hash(trace),
        samples,
      }
      if (before) {
        const old = before.results.find((r) => r.game === g.id && r.role === role)
        assert(old, 'Missing comparison')
        const d = samples.map((p, i) => p - old.samples[i])
        row.delta = fmt(mean(d))
        row.pairedSE = fmt(
          Math.sqrt(sum(d.map((x) => (x - mean(d)) ** 2)) / Math.max(1, trials - 1) / trials),
        )
      }
      results.push(row)
    }
  }
} finally {
  Math.random = orig
}
const output = { seed, trials, skill, matches, decisions, results }
if (opt.output) writeFileSync(opt.output, JSON.stringify(output, null, 2) + '\n')
console.log({ seed, trials, skill, matches, decisions })
console.table(results.filter((r) => (before ? r.delta : true)).map(({ samples, hash, ...r }) => r))
