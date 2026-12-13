// Accelerated active-turn workload for the real rules engine, in one process.
// No sockets or storage. No idle intervals. Only a legal, non-forced decision
// advances the clock. Simultaneous seats share one clock window.
// node tests/bot-soak.js --hours=100000 --seed=391831 --output=run.json
// Resume a checkpoint with --resume or reproduce a match with --replay=INDEX.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// Include the rule modules the runtime actually loaded, including nested
// public helpers and generated policy tables. Relative names keep a moved
// checkout reproducible. Detach before the first measured turn.
const digest = (x) => createHash('sha256').update(x).digest('hex')
const sources = [['bot-soak.js', digest(readFileSync(import.meta.filename))]]
const hooks = registerHooks({
  load(url, context, next) {
    const loaded = next(url, context)
    if (url.startsWith('file:')) {
      const path = fileURLToPath(url)
      sources.push([
        relative(import.meta.dirname, path)
          .split(sep)
          .join('/'),
        digest(loaded.source ?? readFileSync(path)),
      ])
    }
    return loaded
  },
})
const { start, active, catalog, play, clock, view, leader } = await import('../server/games.js')
const { decide } = await import('../server/bots.js')
hooks.deregister()
const build = digest(JSON.stringify(sources.sort()))

const opt = Object.fromEntries(process.argv.slice(2).map((x) => x.slice(2).split('=')))
const seed = Number(opt.seed ?? 391831),
  hours = Number(opt.hours ?? 100000)
const games = catalog().filter((g) => !opt.games || opt.games.split(',').includes(g.id))
assert(Number.isSafeInteger(seed) && Number.isFinite(hours) && hours > 0 && games.length)
const names = ['Mara', 'Sol', 'Rook', 'Noor', 'Silas', 'Juno', 'Iris', 'Edda']
const levels = ['expert', 'house', 'relaxed']
const banned = new Set(['undo', 'back', 'reset', 'shuffle'])
const sum = (a) => a.reduce((x, y) => x + y, 0)
const configuration = {
  build,
  seed,
  hours,
  catalog: games.map((g) => g.id),
  decisionWindowMs: [1000, 88999],
  forcedMs: 0,
  deadlineMs: 90000,
  fullBotInterval: 8,
  restoreInterval: 32,
}
const counts = () => ({
  matches: 0,
  actions: 0,
  botActions: 0,
  forced: 0,
  revisions: 0,
  ms: 0,
  overlapMs: 0,
  privateChecks: 0,
  restores: 0,
  budgetChecks: 0,
  resourceChecks: 0,
  maxMoves: 0,
  maxMs: 0,
  wins: [0, 0, 0, 0, 0, 0, 0, 0],
  draws: 0,
})
const resume = 'resume' in opt
const report = resume
  ? JSON.parse(readFileSync(opt.output, 'utf8'))
  : {
      configuration,
      totals: counts(),
      games: Object.fromEntries(games.map((g) => [g.id, counts()])),
      fingerprint: '',
      node: process.version,
      wallSeconds: 0,
      cpuSeconds: 0,
    }
if (resume)
  assert.equal(
    report.configuration?.build,
    build,
    'Rules changed since the checkpoint. Start a fresh run.',
  )
assert.deepEqual(configuration, report.configuration)
const t0 = performance.now(),
  cpu0 = process.threadCpuUsage(),
  wall = report.wallSeconds,
  cpu = report.cpuSeconds
const oldClock = Date.now,
  oldRandom = Math.random
const epoch = Date.UTC(2026, 11, 12, 18)
let now = epoch
const cpuSeconds = () => {
  const d = process.threadCpuUsage(cpu0)
  return (d.user + d.system) / 1e6
}
function persist() {
  report.wallSeconds = wall + (performance.now() - t0) / 1000
  report.cpuSeconds = cpu + cpuSeconds()
  if (opt.output) {
    const temp = opt.output + '.partial'
    writeFileSync(temp, JSON.stringify(report, null, 2) + '\n')
    renameSync(temp, opt.output)
  }
  const q = report.totals
  console.log(
    JSON.stringify({
      hours: +(q.ms / 3600000).toFixed(3),
      matches: q.matches,
      actions: q.actions,
      bots: q.botActions,
      wallS: +report.wallSeconds.toFixed(1),
      cpuS: +report.cpuSeconds.toFixed(1),
      fingerprint: report.fingerprint.slice(0, 12),
    }),
  )
}
function random(index, n) {
  // Independent streams for every deal, seat and clock. A replay starts
  // directly at any index, without waiting for previous matches.
  let a = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(n + 1, 0x95ad24d7)) | 0
  return () => {
    let t = (a = (a + 0x6d2b79f5) | 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function audit(s, ids, old, prize, answer, budget, m) {
  const z = s.score
  if (budget) {
    const balance = s.money || s.coins
    for (let i = 0; i < 2; i++) {
      const cost = s.splitLots
        ? ids[i] === ids[1 - i]
          ? +ids[i]
          : Math.max(0, ids[i] - ids[1 - i])
        : s.id === 'bells' || s.id === 'bingo' || +ids[i] > +ids[1 - i]
          ? +ids[i]
          : 0
      assert.equal(balance[i], budget[i] - cost, 'Auction ledger')
      assert.ok(balance[i] >= 0)
      if (s.id === 'gems') assert.equal(z[i], sum(s.gems[i].map((x) => x * x)))
      if (s.id === 'bound') assert.equal(z[i], balance[i] + 2 * Math.min(...s.cache[i]))
    }
    m.budgetChecks++
  }
  if (answer != null)
    for (let i = 0; i < 2; i++) assert.equal(z[i], old[i] + Number(ids[i] === answer), 'Quiz score')
  if (s.hands)
    for (let i = 0; i < z.length; i++) {
      const card = s.id === 'small' ? +ids[i] >> 1 : +ids[i]
      assert.ok(!s.hands[i].includes(card), 'Spent rank')
      assert.equal(s.hands[i].length, (s.id === 'small' ? 11 : s.id === 'stairs' ? 8 : 7) - s.rev)
    }
  if (s.id === 'crown') {
    const ranks = ids.map(Number)
    const best = prize > 0 ? Math.max(...ranks) : Math.min(...ranks)
    const winner = ranks.indexOf(best) === ranks.lastIndexOf(best) ? ranks.indexOf(best) : -1
    assert.equal(s.reveal.winner, winner)
    for (let i = 0; i < z.length; i++)
      assert.equal(z[i], old[i] + (i === winner ? Math.abs(prize) : 0), 'Crown payout')
  }
  if (s.id === 'small')
    for (let i = 0; i < 2; i++) {
      const card = +ids[i] >> 1,
        rival = +ids[1 - i] >> 1
      const bonus = rival !== prize && Boolean(+ids[i] % 2) === rival > prize
      assert.equal(z[i], old[i] + Number(card === prize) + 2 * Number(bonus))
    }
}
function resources(s, harvest, m) {
  const z = s.score
  switch (s.id) {
    case 'sow':
      assert.equal(sum(s.b) + sum(z), harvest)
      break
    case 'path':
      assert.equal(sum(s.b), sum(z) + 1)
      break
    case 'pairs':
      assert.equal(s.done.length, 2 * sum(z))
      break
    case 'fence':
      assert.equal(sum(z), 9)
      break
    case 'goats':
      assert.equal(s.b.filter((x) => x === 1).length, 4)
      assert.equal(s.b.filter((x) => x === 0).length, z[0])
      assert.equal(sum(z) + s.reserve[0], 20)
      break
    case 'mill':
      for (let i = 0; i < 2; i++) assert.equal(s.b.filter((x) => x === i).length, z[i])
      break
    case 'tour':
      assert.equal(s.b.filter((x) => x > 0).length, z[0])
      break
    case 'orbit':
    case 'walls':
    case 'trail':
      for (let i = 0; i < 2; i++) assert.equal(z[i], sum(s.value.filter((_, k) => s.b[k] === i)))
      break
    case 'seven':
      assert.equal(z[0], 16)
      assert.equal(new Set(s.b).size, 49)
      break
    default:
      return
  }
  m.resourceChecks++
}
function combine(target, m) {
  for (const k of Object.keys(m)) {
    if (k === 'wins') for (let i = 0; i < m.wins.length; i++) target.wins[i] += m.wins[i]
    else if (k === 'maxMoves' || k === 'maxMs') target[k] = Math.max(target[k], m[k])
    else target[k] += m[k]
  }
}
function run(index) {
  const g = games[index % games.length]
  const trial = Math.floor(index / games.length)
  const n = g.id === 'crown' ? 2 + (trial % 7) : 2
  const deal = random(index, 0),
    timing = random(index, 1)
  const policies = Array.from({ length: n }, (_, j) => random(index, 2 + j))
  const skill = levels[Math.floor(trial / 8) % levels.length]
  const full = trial % 8 === 0 || g.id === 'seven'
  const sample = trial % 32 === 0
  const m = counts(),
    trace = []
  const started = epoch + report.totals.ms
  now = started
  Math.random = deal
  let s = start(g.id, names.slice(0, n))
  if (g.id === 'veil') s.botSeats = s.names.map(() => full)
  const harvest = g.id === 'sow' ? sum(s.b) : 0
  try {
    while (!s.over) {
      const rev = s.rev,
        begin = now,
        deadline = clock(90),
        sealed = s.turn === -1
      assert.ok(rev < 750, 'No termination')
      assert.equal(deadline - begin, configuration.deadlineMs)
      const old = sealed ? s.score.slice() : null
      const prize = g.id === 'crown' ? s.pots[s.round - 1] : s.dealer
      const answer = s.answer
      const balance = (s.money || s.coins)?.slice()
      const ids = [],
        orders = []
      for (let j = 0; j < (sealed ? n : 1); j++) {
        const i = sealed ? j : s.turn
        assert.ok(active(s, i))
        const v = view(s, i)
        assert.ok(v.actions.length, 'No legal move')
        Math.random = policies[i]
        let action
        const options = v.actions.filter((a) => !banned.has(a.id))
        const policy = full || (g.id === 'pairs' && rev >= 24)
        if (policy) {
          action = decide(v, skill, s.recalled, s.id === 'pact' ? s.history : undefined)
          m.botActions++
        } else {
          action = options[Math.floor(Math.random() * options.length)]?.id
        }
        assert.ok(
          v.actions.some((a) => a.id === action),
          'Unlisted choice',
        )
        ids[i] = action
        const forced = options.length <= 1
        if (forced) m.forced++
        // An explicit stress distribution, not an estimate of how long humans
        // need. Spend 1–89 virtual seconds on an actual choice. Sealed seats
        // start together and only the latest commitment advances the round.
        const ms = forced ? 0 : 1000 + Math.floor(timing() * 88000)
        orders.push({ i, ms, visible: sample && sealed ? JSON.stringify(v) : null })
      }
      if (sealed) orders.sort((a, b) => a.ms - b.ms)
      Math.random = deal
      for (let j = 0; j < orders.length; j++) {
        const { i, ms, visible } = orders[j]
        now = begin + ms
        if (j) m.overlapMs += orders[j - 1].ms
        assert.ok(now < deadline && (!s.expiry || now < s.expiry), 'Expired decision')
        if (visible && j) {
          assert.equal(JSON.stringify(view(s, i)), visible, 'Sealed observation changed')
          m.privateChecks++
        }
        trace.push([i, ids[i], now - started])
        assert.ok(play(s, i, ids[i]), 'Rejected choice')
        m.actions++
        if (sample && m.actions === 1) {
          s = JSON.parse(JSON.stringify(s))
          m.restores++
        }
        if (j < orders.length - 1) {
          assert.equal(s.rev, rev)
          assert.equal(s.pending[i], ids[i])
          assert.ok(!active(s, i))
          if (sample) assert.ok(!play(s, i, ids[i]), 'Duplicate commitment accepted')
        }
      }
      assert.equal(s.rev, rev + 1)
      assert.ok(s.score.every(Number.isFinite))
      if (sealed) {
        assert.ok(s.pending.every((k) => k === null))
        audit(s, ids, old, prize, answer, balance, m)
      }
    }
    assert.ok(Number.isInteger(s.winner) && s.winner >= -1 && s.winner < n)
    if (s.turn === -1) assert.equal(s.winner, leader(s.score))
    assert.ok(!active(s, 0) && !play(s, 0, trace[0][1]))
    resources(s, harvest, m)
    m.matches = 1
    m.maxMoves = m.actions
    m.revisions = s.rev
    m.ms = m.maxMs = now - started
    if (s.winner === -1) m.draws++
    else m.wins[s.winner]++
    combine(report.games[g.id], m)
    combine(report.totals, m)
    report.fingerprint = digest(
      report.fingerprint + JSON.stringify([index, g.id, trace, s.score, s.winner]),
    )
    if (opt.replay != null)
      console.log(
        JSON.stringify({ seed, index, id: g.id, trace, winner: s.winner, score: s.score, ms: m.ms }),
      )
  } catch (err) {
    console.error(
      JSON.stringify({
        seed,
        index,
        id: g.id,
        trial,
        trace,
        round: s.round,
        rev: s.rev,
        score: s.score,
      }),
    )
    throw err
  }
}
try {
  Date.now = () => now
  if (opt.replay != null) run(Number(opt.replay))
  else {
    let last = t0
    while (report.totals.ms < hours * 3600000) {
      run(report.totals.matches)
      if (report.totals.matches % 500 === 0 && performance.now() - last >= 30000) {
        persist()
        last = performance.now()
      }
    }
    persist()
  }
} finally {
  Date.now = oldClock
  Math.random = oldRandom
}
