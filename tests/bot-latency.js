// In-process benchmark on Node 24. No storage, sockets, human records or network.
// Capture a baseline with --output=before.json, then rerun with --check=before.json.
// Default full matches, --fixed warmed positions, or --burst=mixed|sealed for 100 seats.
// Optional --seed=283103 --trials=8 --skills=expert,house,relaxed --games=five,crown
// A policy, its opponent and the deal never share a random stream.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { start, play, active, catalog, bot, view } from '../server/games.js'

const args = Object.fromEntries(process.argv.slice(2).map((x) => x.replace(/^--/, '').split('=')))
const games = catalog().filter((g) => !args.games || args.games.split(',').includes(g.id))
const trials = Number(args.trials || 8),
  seed = Number(args.seed || 283103)
const profiles = (args.skills || 'expert,house,relaxed').split(',')
assert(Number.isSafeInteger(trials) && trials > 0 && Number.isSafeInteger(seed) && games.length)
assert(profiles.every((p) => ['expert', 'house', 'relaxed'].includes(p)))
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
function random(key) {
  let n = parseInt(hash(key).slice(0, 8), 16)
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) | 0
    return (n >>> 0) / 4294967296
  }
}
const names = ['Mara', 'Silas', 'Noor', 'Rook', 'Perrin', 'Sol', 'Edda', 'Juno']
const cpu = () => {
  const { user, system } = process.threadCpuUsage()
  return user + system
}
const summary = (a) => {
  const wall = a.map((v) => v.wall).sort((a, b) => a - b)
  const sortedCpu = a.map((v) => v.cpu).sort((a, b) => a - b)
  const p = (x) => wall[Math.ceil(x * wall.length) - 1]
  const aggregate = (k) => Math.round(a.reduce((t, v) => t + v[k], 0))
  const peak = a.reduce((x, y) => (y.wall > x.wall ? y : x))
  return {
    n: a.length,
    wallUs: aggregate('wall'),
    cpuUs: aggregate('cpu'),
    p95CpuUs: sortedCpu[Math.ceil(0.95 * a.length) - 1],
    cpuOver20ms: sortedCpu.filter((t) => t > 2e4).length,
    medianUs: p(0.5),
    p95Us: p(0.95),
    p99Us: p(0.99),
    peakUs: p(1),
    over20ms: wall.filter((t) => t > 2e4).length,
    peakTrial: peak.trial,
    peakRound: peak.round,
  }
}
// Repeat reachable positions in warmed batches to resolve sub-millisecond differences.
// These measurements describe an individual bot call, not overall match speed.
function fixed() {
  const results = [],
    old = Math.random
  try {
    for (const [id, skill, n, seats = 2] of [
      ['twenty', 'house', 2500],
      ['draw', 'house', 2500],
      ['five', 'expert', 240],
      ['goats', 'expert', 40],
      ['fence', 'expert', 32],
      ['bound', 'expert', 20],
      ['crown', 'expert', 180, 8],
    ]) {
      if (!games.some((g) => g.id === id) || !profiles.includes(skill)) continue
      Math.random = random([seed, id, 'setup'])
      const s = start(id, names.slice(0, seats))
      if (id === 'draw' || id === 'twenty') {
        if (id === 'draw') {
          s.deck.splice(s.deck.indexOf(6), 1)
          s.deck.push(6)
        } else Math.random = () => 0.15
        assert.ok(play(s, 0, 'roll'))
      }
      if (id === 'fence')
        for (let j = 0; j < 11; j++) assert.ok(play(s, s.turn, view(s, s.turn).actions[0].id))
      const i = s.turn < 0 ? 0 : s.turn
      const choices = new Array(n),
        cpuUs = [],
        wallUs = []
      Math.random = random([seed, id, 'turn'])
      for (let j = 0; j < n; j++) bot(s, i, skill)
      const stamps = []
      for (let batch = 0; batch < 5; batch++) {
        const c = cpu(),
          t = performance.now()
        for (let j = 0; j < n; j++) choices[j] = bot(s, i, skill)
        wallUs.push(((performance.now() - t) * 1000) / n)
        cpuUs.push((cpu() - c) / n)
        stamps.push(hash(choices))
      }
      const median = (a) => +a.sort((x, y) => x - y)[2].toFixed(3)
      results.push({
        id,
        seats,
        skill,
        n,
        medianCpuUs: median(cpuUs),
        medianWallUs: median(wallUs),
        decisions: hash(stamps),
      })
    }
  } finally {
    Math.random = old
  }
  assert.ok(results.length, 'No matching fixed positions')
  const outcomes = (r) =>
    r.results.map(({ id, seats, skill, decisions }) => [id, seats, skill, decisions])
  const report = { node: process.version, seed, results }
  if (args.check)
    assert.deepEqual(
      outcomes(report),
      outcomes(JSON.parse(readFileSync(args.check, 'utf8'))),
      'Fixed actions changed',
    )
  if (args.output) writeFileSync(args.output, JSON.stringify(report, null, 2) + '\n')
  console.table(results.map(({ decisions, ...rest }) => rest))
}
// One turn per active seat, yielding between waves. All jobs in a wave
// arrive together on this single event loop. Includes rule validation,
// excludes networking, persistence, human think time and table animations.
async function burst(mode) {
  assert.ok(['mixed', 'sealed'].includes(mode))
  assert.ok(!args.games, 'Burst mode uses the whole catalogue')
  const solo = mode === 'mixed' ? games.filter((g) => g.solo) : []
  const duels = games.filter((g) => !g.solo && (mode === 'mixed' || start(g.id).turn === -1))
  const pairs = (100 - solo.length - 8) / 2
  assert.ok(Number.isInteger(pairs))
  const costs = { move: [], queue: [], wave: [] }
  const old = Math.random
  const completed = [],
    coverage = new Set()
  let ready = 0
  for (let trial = 0; trial < trials; trial++) {
    const skill = profiles[trial % profiles.length]
    const seats = [
      ['crown', 8],
      ...solo.map((g) => [g.id, 1]),
      ...Array.from({ length: pairs }, (_, k) => [duels[(trial * pairs + k) % duels.length].id, 2]),
    ]
    assert.equal(
      seats.reduce((a, [, n]) => a + n, 0),
      100,
    )
    const tables = seats.map(([id, n], j) => {
      coverage.add(id)
      const stream = (key) => random([seed, mode, trial, j, key])
      const deal = stream('deal')
      Math.random = deal
      // A solo challenge has two score slots and one playable seat.
      const s = start(id, names.slice(0, Math.max(2, n)))
      Math.random = old
      if (id === 'veil') s.botSeats = s.names.map(() => true)
      return { s, deal, trace: [], policy: Array.from({ length: n }, (_, i) => stream(i)) }
    })
    let round = 0
    while (tables.some((t) => !t.s.over)) {
      assert.ok(++round <= 750)
      const jobs = []
      for (const t of tables)
        for (let i = 0; i < t.policy.length; i++) if (active(t.s, i)) jobs.push([t, i])
      assert(jobs.length)
      if (mode === 'sealed' && round === 1) assert.equal(jobs.length, 100)
      ready = Math.max(ready, jobs.length)
      await new Promise((resolve) => setImmediate(resolve))
      const begin = performance.now(),
        before = cpu()
      try {
        for (const [{ s, deal, policy, trace }, i] of jobs) {
          const c = cpu(),
            time = performance.now()
          Math.random = policy[i]
          const action = bot(s, i, skill)
          Math.random = deal
          assert.ok(play(s, i, action), s.id + ' illegal choice')
          costs.move.push({
            wall: Math.round((performance.now() - time) * 1e3),
            cpu: cpu() - c,
            trial,
            round,
          })
          costs.queue.push({ wall: Math.round((time - begin) * 1e3), cpu: c - before, trial, round })
          trace.push([i, action, s.score.slice()])
        }
      } finally {
        Math.random = old
      }
      costs.wave.push({
        wall: Math.round((performance.now() - begin) * 1e3),
        cpu: cpu() - before,
        trial,
        round,
      })
    }
    for (const { s, trace } of tables) completed.push(hash([s.id, skill, trace, s.winner, s.summary]))
  }
  const totals = Object.fromEntries(Object.entries(costs).map(([k, v]) => [k, summary(v)]))
  const report = {
    node: process.version,
    seed,
    mode,
    trials,
    profiles,
    seats: 100,
    peakReady: ready,
    coverage: coverage.size,
    matches: completed.length,
    decisions: hash(completed),
    totals,
  }
  if (args.check)
    assert.equal(
      report.decisions,
      JSON.parse(readFileSync(args.check, 'utf8')).decisions,
      'Burst outcomes changed',
    )
  if (args.output) writeFileSync(args.output, JSON.stringify(report, null, 2) + '\n')
  console.log(
    mode,
    '100 seats,',
    report.peakReady,
    'ready at once,',
    report.matches,
    'matches,',
    coverage.size,
    'games',
  )
  console.table(totals)
}

if (args.burst) await burst(args.burst)
else if ('fixed' in args) fixed()
else {
  const results = [],
    totals = new Map(['start', 'bot', 'play'].map((k) => [k, []]))
  const old = Math.random
  try {
    for (const g of games)
      for (const seats of g.id === 'crown' ? [2, 8] : [2]) {
        const table = { id: g.id, seats, skills: [] }
        results.push(table)
        for (const skill of profiles) {
          const botCosts = [],
            matches = []
          let trial = 0
          function measure(kind, round, fn) {
            const c = cpu(),
              t = performance.now(),
              value = fn()
            const sample = {
              wall: Math.round((performance.now() - t) * 1e3),
              cpu: cpu() - c,
              trial,
              round,
            }
            totals.get(kind).push(sample)
            if (kind === 'bot') botCosts.push(sample)
            return value
          }
          for (; trial < trials; trial++) {
            const stream = (role) => random([seed, g.id, seats, trial, role])
            const deal = stream('deal')
            const policy = Array.from({ length: seats }, (_, j) => stream(j))
            Math.random = deal
            const s = measure('start', 0, () => start(g.id, names.slice(0, seats)))
            if (s.id === 'veil') s.botSeats = s.names.map(() => true)
            const trace = []
            while (!s.over) {
              assert(trace.length < 750, g.id + ' exceeded 750 actions')
              const i = policy.findIndex((_, k) => active(s, k))
              assert(i >= 0, g.id + ' has no active seat')
              Math.random = policy[i]
              const id = measure('bot', s.round, () => bot(s, i, skill))
              Math.random = deal
              assert(
                measure('play', s.round, () => play(s, i, id)),
                g.id + ' illegal choice',
              )
              trace.push([i, id, s.score.slice()])
            }
            matches.push(hash([trace, s.winner, s.summary]))
          }
          table.skills.push({ skill, ...summary(botCosts), decisions: hash(matches) })
        }
      }
  } finally {
    Math.random = old
  }
  const report = {
    node: process.version,
    seed,
    trials,
    results,
    totals: Object.fromEntries([...totals].map(([k, v]) => [k, summary(v)])),
  }
  const outcomes = (r) =>
    r.results.map((t) => [t.id, t.seats, t.skills.map((p) => [p.skill, p.decisions])])
  if (args.check)
    assert.deepEqual(
      outcomes(report),
      outcomes(JSON.parse(readFileSync(args.check, 'utf8'))),
      'Bot outcomes changed',
    )
  if (args.output) writeFileSync(args.output, JSON.stringify(report, null, 2) + '\n')
  console.log(results.length * profiles.length * trials, 'matches', report.totals.bot.n, 'decisions')
  console.table(report.totals)
  console.table(
    results
      .flatMap((g) =>
        g.skills.map(({ skill, cpuUs, n, p95Us, peakUs, over20ms, peakRound }) => ({
          game: g.id + (g.seats > 2 ? g.seats : ''),
          skill,
          n,
          cpuUs,
          meanCpuUs: Math.round(cpuUs / n),
          p95Us,
          peakUs,
          over20ms,
          peakRound,
        })),
      )
      .sort((a, b) => b.cpuUs - a.cpuUs)
      .slice(0, Number(args.rows || 16)),
  )
}
