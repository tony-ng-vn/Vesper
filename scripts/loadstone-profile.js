// Local engine timings only. Use a fresh process with --expose-gc. Group
// corresponding decisions at multiple tables on this one worker thread.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpu, keyed, options } from './bot-tools.js'

const args = options()
const count = Number(args.batches || 32),
  tables = Number(args.tables || 12)
const seed = Number(args.seed || 563981),
  skill = args.skill || 'expert'
assert(['expert', 'house'].includes(skill))
assert([count, tables].every((n) => Number.isSafeInteger(n) && n > 0))
assert(global.gc, 'Run node --expose-gc scripts/loadstone-profile.js')
const snapshot = () => {
  global.gc()
  const { heapUsed, arrayBuffers, rss } = process.memoryUsage()
  return { heapUsed, arrayBuffers, rss }
}
const before = snapshot()
const boot = cpu()
const { start, playBot } = await import('../server/games.js')
const moduleCPU = cpu() - boot
snapshot()
const original = Math.random
function fresh(number) {
  const rng = keyed(['loadstone-profile', seed, number])
  Math.random = rng
  const s = start('weights')
  s.skill = skill
  return { s, rng }
}
function summary(samples) {
  const a = samples.slice().sort((a, b) => a - b)
  const p = (x) => a[Math.ceil(x * a.length) - 1]
  return {
    n: a.length,
    mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1),
    p50: p(0.5),
    p95: p(0.95),
    p99: p(0.99),
    max: p(1),
  }
}
const elapsed = (start) => Math.round(1000 * (performance.now() - start))
const limits = createHash('sha256')
const all = [],
  byRound = Array.from({ length: 7 }, () => []),
  burst = [],
  cost = Array(7).fill(0)
function batch(index, measure) {
  const players = Array.from({ length: tables }, (_, i) => fresh(index * tables + i))
  for (let r = 0; r < 7; r++)
    for (let seat = 0; seat < 2; seat++) {
      // Check that fresh runs of different policies received identical
      // public limits. This digest is outside the timed interval.
      if (measure && seat === 0) limits.update(players.map(({ s }) => s.limit.toString(16)).join(''))
      const stamp = performance.now(),
        begin = cpu()
      for (const { s, rng } of players) {
        Math.random = rng
        assert.equal(s.round, r + 1)
        const now = performance.now()
        const ok = playBot(s, seat)
        const duration = elapsed(now)
        assert(ok)
        if (measure) {
          all.push(duration)
          byRound[r].push(duration)
        }
      }
      if (measure) {
        cost[r] += cpu() - begin
        burst.push(elapsed(stamp))
      }
    }
  assert(players.every(({ s }) => s.over))
}
try {
  const { s } = fresh(-1)
  s.limit = 11
  snapshot()
  const ready = snapshot()
  const wallStart = performance.now(),
    startCPU = cpu()
  const ok = playBot(s, 0)
  const firstCPU = cpu() - startCPU,
    firstWall = elapsed(wallStart)
  assert(ok)
  snapshot()
  const opening = snapshot()
  for (let i = -4; i < 0; i++) batch(i, false)
  const warm = snapshot()
  for (let i = 0; i < count; i++) batch(i, true)
  const after = snapshot()
  const clockStart = cpu()
  for (let j = 0; j < 10000; j++) cpu()
  const clockCPU = (cpu() - clockStart) / 10000
  const result = {
    node: process.version,
    skill,
    tables,
    batches: count,
    seed,
    microseconds: {
      moduleCPU,
      firstCPU,
      firstWall,
      clockCPU,
      // Thread CPU can advance in multi-millisecond ticks. Only interpret
      // accumulated CPU means. Individual latency percentiles use elapsed time.
      meanCpuByRound: cost.map((x) => +(x / (2 * tables * count)).toFixed(1)),
      meanCPU: +(cost.reduce((x, y) => x + y, 0) / all.length).toFixed(1),
      perMoveWall: summary(all),
      wallByRound: byRound.map(summary),
      burstWall: summary(burst),
    },
    bytes: { before, ready, opening, warm, after },
    limitSignature: limits.digest('hex'),
  }
  if (!args.row) console.log(JSON.stringify(result, null, 2))
  else {
    assert(['earlier', 'current'].includes(args.row))
    const { meanCPU, perMoveWall: move, burstWall: burst } = result.microseconds
    const fields = {
      source: args.row,
      seed,
      node: process.version,
      tables,
      batches: count,
      first_wall_us: firstWall,
      first_cpu_us: firstCPU,
      mean_cpu_us: meanCPU,
      move_p50_us: move.p50,
      move_p95_us: move.p95,
      move_p99_us: move.p99,
      move_max_us: move.max,
      burst_p50_us: burst.p50,
      burst_p95_us: burst.p95,
      burst_p99_us: burst.p99,
      burst_max_us: burst.max,
      opening_array_delta: opening.arrayBuffers - ready.arrayBuffers,
      opening_heap_delta: opening.heapUsed - ready.heapUsed,
      warm_arrays: warm.arrayBuffers,
      after_arrays: after.arrayBuffers,
      warm_heap: warm.heapUsed,
      after_heap: after.heapUsed,
      after_rss: after.rss,
      limit_sha256: result.limitSignature,
    }
    if (args.header === 'yes') console.log(Object.keys(fields).join(','))
    console.log(Object.values(fields).join(','))
  }
} finally {
  Math.random = original
}
