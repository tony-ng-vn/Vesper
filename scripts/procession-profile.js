// Compare the same public histories. Each table is played forward with
// scripted legal ranks between timed queries. No network or retained game.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpu, keyed, options } from './bot-tools.js'
import { start, play, bot } from '../server/games.js'

const cfg = options(),
  seed = Number(cfg.seed || 416701)
const batches = Number(cfg.batches || 10),
  tables = Number(cfg.tables || 12)
assert([tables, batches].every((n) => Number.isSafeInteger(n) && n > 0))
assert(global.gc, 'Use node --expose-gc scripts/procession-profile.js')
const source = cfg.row || 'local'
const ranks = [1, 2, 3, 4, 5, 6, 7, 8]
function shuffle(read) {
  const h = ranks.slice()
  for (let n = 8; n > 1; n--) {
    const k = Math.floor(read() * n)
    ;[h[n - 1], h[k]] = [h[k], h[n - 1]]
  }
  return h
}
const digest = createHash('sha256')
const patterns = { shuffled: null, rising: '12345678', falling: '87654321', bait: '87635214' }
function fresh(type, run, table) {
  const deal = keyed([seed, type, run, table]),
    draw = keyed(['policy', seed, type, run, table])
  const mine = shuffle(deal),
    other = patterns[type]?.split('').map(Number) ?? shuffle(deal)
  const seat = (table + run) & 1
  if (run >= 0) digest.update([type, seat, mine.join(''), other.join('')].join('/') + '\n')
  Math.random = deal
  const s = start('stairs')
  return { s, mine, other, seat, draw }
}
function snapshot() {
  global.gc()
  const { heapUsed, arrayBuffers, rss } = process.memoryUsage()
  return { heapUsed, arrayBuffers, rss }
}
const elapsed = (stamp) => Math.round(1000 * (performance.now() - stamp))
const samples = () => ({ moves: [], bursts: [], cost: 0 })
const sections = Object.fromEntries(Object.keys(patterns).map((k) => [k, samples()]))
function run(type, number) {
  const games = Array.from({ length: tables }, (_, i) => fresh(type, number, i))
  const data = sections[type]
  for (let i = 0; i < 8; i++) {
    const mark = performance.now(),
      begin = cpu()
    for (const { s, seat, draw } of games) {
      Math.random = draw
      const t = performance.now()
      const picked = bot(s, seat, 'expert')
      const wall = elapsed(t)
      assert(picked)
      if (number >= 0) data.moves.push(wall)
    }
    if (number >= 0) {
      data.cost += cpu() - begin
      data.bursts.push(elapsed(mark))
    }
    // Record and resolve the scripted pair outside the measured interval.
    for (const { s, seat, mine, other } of games) {
      assert(play(s, seat, String(mine[i])))
      assert(play(s, 1 - seat, String(other[i])))
    }
  }
  assert(games.every(({ s }) => s.over))
}
const percentile = (values, p) => {
  const list = values.slice().sort((x, y) => x - y)
  return list[Math.ceil(p * list.length) - 1]
}
function describe({ moves, bursts, cost }) {
  return {
    n: moves.length,
    cpu: +(cost / moves.length).toFixed(1),
    p50: percentile(moves, 0.5),
    p95: percentile(moves, 0.95),
    p99: percentile(moves, 0.99),
    max: percentile(moves, 1),
    burst95: percentile(bursts, 0.95),
    burstMax: percentile(bursts, 1),
  }
}
const original = Math.random
try {
  const one = fresh('falling', -3, 0)
  Math.random = one.draw
  snapshot()
  const ready = snapshot()
  const mark = performance.now()
  const ok = bot(one.s, one.seat, 'expert')
  const first = elapsed(mark)
  assert(ok)
  snapshot()
  const opened = snapshot()
  for (let i = -2; i < 0; i++) for (const k of Object.keys(patterns)) run(k, i)
  const warm = snapshot()
  for (let i = 0; i < batches; i++) for (const k of Object.keys(patterns)) run(k, i)
  const after = snapshot()
  const groups = Object.values(sections)
  const total = describe({
    moves: groups.flatMap((s) => s.moves),
    bursts: groups.flatMap((s) => s.bursts),
    cost: groups.reduce((sum, s) => sum + s.cost, 0),
  })
  const metrics = Object.fromEntries(Object.entries(sections).map(([k, v]) => [k, describe(v)]))
  const signature = digest.digest('hex')
  const fields = {
    source,
    seed,
    node: process.version,
    tables,
    batches,
    choices: total.n,
    first_us: first,
    mean_cpu_us: total.cpu,
    p50_us: total.p50,
    p95_us: total.p95,
    p99_us: total.p99,
    max_us: total.max,
    burst_p95_us: total.burst95,
    burst_max_us: total.burstMax,
    shuffled_cpu_us: metrics.shuffled.cpu,
    rising_cpu_us: metrics.rising.cpu,
    falling_cpu_us: metrics.falling.cpu,
    bait_cpu_us: metrics.bait.cpu,
    ready_arrays: ready.arrayBuffers,
    opened_arrays: opened.arrayBuffers,
    warm_arrays: warm.arrayBuffers,
    after_arrays: after.arrayBuffers,
    warm_heap: warm.heapUsed,
    after_heap: after.heapUsed,
    after_rss: after.rss,
    history_sha256: signature,
  }
  if (cfg.row) {
    if (cfg.header === 'yes') console.log(Object.keys(fields).join(','))
    console.log(Object.values(fields).join(','))
  } else console.log(JSON.stringify({ fields, metrics }, null, 2))
} finally {
  Math.random = original
}
