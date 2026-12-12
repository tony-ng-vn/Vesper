// Repeat an untouched public position with every hidden lantern location.
// Time only a complete server bot call (includes the seat projection).
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { bot, start } from '../server/games.js'
const opt = Object.fromEntries(process.argv.slice(2).map((x) => x.slice(2).split('=')))
const seed = +(opt.seed || 771),
  trials = +(opt.trials || 11),
  count = 36 * +(opt.repeats || 20)
assert(Number.isSafeInteger(seed) && trials > 0 && count > 0)
const cpu = () => {
  const { user, system } = process.threadCpuUsage()
  return user + system
}
const original = Math.random
let state = seed
const samples = []
const digest = createHash('sha256')
const played = new Set()
try {
  Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
  const states = Array.from({ length: 36 }, (_, target) => ({ ...start('hunt'), target }))
  const choices = new Array(count)
  for (let t = -2; t < trials; t++) {
    const before = cpu(),
      time = performance.now()
    for (let j = 0; j < count; j++) choices[j] = bot(states[j % 36], 0, 'expert')
    const wall = (performance.now() - time) * 1000,
      elapsed = cpu() - before
    if (t < 0) continue
    samples.push([elapsed / count, wall / count])
    for (const id of choices) {
      assert.ok(+id >= 0 && +id < 36)
      played.add(id)
    }
    digest.update(JSON.stringify(choices))
  }
} finally {
  Math.random = original
}
const median = (k) => samples.map((x) => x[k]).sort((a, b) => a - b)[Math.floor(trials / 2)]
const result = {
  seed,
  trials,
  count,
  digest: digest.digest('hex'),
  distinct: played.size,
  // Single-thread CPU time can be coarse on Linux. Aggregate across batches.
  meanCpuUs: samples.reduce((sum, s) => sum + s[0], 0) / trials,
  medianWallUs: median(1),
}
if (opt.check)
  assert.equal(
    result.digest,
    JSON.parse(readFileSync(opt.check, 'utf8')).digest,
    'Opening decisions changed',
  )
if (opt.output) writeFileSync(opt.output, JSON.stringify(result, null, 2) + '\n')
console.log(result)
