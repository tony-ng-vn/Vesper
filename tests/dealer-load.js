// Seeded in-process dealer workload. No listener, real account, storage,
// browser or network transport. Every recorded decision must still resolve.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { house, emptyHouse } from '../server/network.js'
import { games, catalog, start } from '../server/games.js'
import { beginRecord } from '../server/records.js'
import { createSeason } from '../server/survival.js'
const opt = Object.fromEntries(process.argv.slice(2).map((x) => x.slice(2).split('=')))
const seed = +(opt.seed || 619831),
  trials = +(opt.trials || 6),
  waves = +(opt.waves || 48)
const roster = ['Noor', 'Silas', 'Mara', 'Edda', 'Juno', 'Sol', 'Rook', 'Iris']
const selected = catalog().filter((g) => !opt.games || opt.games.split(',').includes(g.id))
const competitive = selected.filter((g) => !g.solo && !g.coop)
assert(selected.length && Number.isSafeInteger(seed) && trials > 0 && waves > 0)
const saved = [Date.now, Math.random]
let now = Date.UTC(2026, 11, 12, 18)
const random = (key) => {
  let state = seed ^ key
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0
    return (state >>> 0) / 4294967296
  }
}
const cpu = () => {
  const { user, system } = process.threadCpuUsage()
  return user + system
}
const probes = new Map()
let views = 0
function measure(label, fn, warm = false) {
  const c = cpu(),
    k = views,
    t = performance.now()
  fn()
  const wall = Math.round((performance.now() - t) * 1000),
    thread = cpu() - c
  if (warm) return
  if (!probes.has(label)) probes.set(label, [])
  probes.get(label).push({ wall, thread, views: views - k })
}
const original = new Map()
for (const g of Object.values(games)) {
  const project = g.view
  original.set(g, project)
  g.view = function (s, i) {
    views++
    return project.call(this, s, i)
  }
}
const counts = { matches: 0, moves: 0 }
const digest = createHash('sha256')
function accept(row) {
  assert.equal(row.header.reason, 'completed')
  const events = row.body.events
  assert.ok(events.length && events.length === row.header.moves)
  for (const a of events) {
    assert.ok(a.after && a.source === 'bot')
    assert.ok(a.before.legal.includes(a.id))
  }
  counts.matches++
  counts.moves += events.length
  digest.update(JSON.stringify([row.header.game, row.header.score, row.header.winner, events]))
}
// One guest in an eight-member season. Each eligible opening completes
// three unattended tables before handing control back to the guest.
function season(id, trial, warm) {
  Math.random = random(301 + trial)
  const db = emptyHouse(),
    h = house(db, new Map()),
    socket = { emit() {} }
  h.connect(socket)
  const guest = db.users[socket.user]
  guest.season = 'season'
  const t = (db.seasons.season = {
    ...createSeason([guest], { count: 8, group: false, playlist: [id] }),
    key: 'season',
  })
  measure('launch/' + id, () => h.receive(socket, { verb: 'ready', key: t.key }), warm)
  assert.ok(t.running && guest.match)
  assert.equal(h.completed.length, 3)
  if (!warm) for (const row of h.completed) accept(row)
}
// Maintain 100 simultaneous games, replacing finished tables for the
// specified number of busy ticks before draining all remaining matches.
function busy(label, slots, skill, contest, warm = false) {
  Math.random = random(1227 + slots)
  const db = emptyHouse(),
    h = house(db, new Map())
  let index = 0,
    ticks = 0,
    open = 0
  function add() {
    const game = contest[index % contest.length]
    const count = game.id === 'crown' && index % 2 ? 8 : 2
    const s = start(game.id, roster.slice(0, count))
    s.skill = skill
    if (s.id === 'veil') s.botSeats = s.names.map(() => true)
    const ids = s.names.map((_, i) => 'bot' + i)
    const m = { s, ids, think: 0, human: false }
    m.record = beginRecord(m, {})
    db.matches['case' + index++] = m
    open++
  }
  while (open < slots) add()
  while (open) {
    const refill = ticks < waves
    if (refill) assert.equal(Object.keys(db.matches).length, slots)
    assert(++ticks < 800 + waves)
    now += 751
    measure('busy/' + label, () => h.tick(), warm || !refill)
    for (const row of h.completed) {
      if (!warm) accept(row)
      assert.ok(db.matches[row.header.id].closed)
      delete db.matches[row.header.id]
      open--
    }
    h.completed.length = 0
    if (refill && ticks < waves) while (open < slots) add()
  }
  assert.equal(Object.keys(db.matches).length, 0)
}
// One occupied table per ruleset to isolate the cost of a normal bot turn.
function single(id, trial, warm) {
  Math.random = random(87131 + trial)
  const db = emptyHouse(),
    h = house(db, new Map())
  const s = start(id, roster.slice(0, 2))
  if (id === 'veil') s.botSeats = [true, true]
  s.skill = 'expert'
  const m = (db.matches.case = { s, ids: ['bot0', 'bot1'], think: 0, human: false })
  m.record = beginRecord(m, {})
  for (let ticks = 0; ticks < 750 && !m.closed; ticks++) {
    now += 751
    measure('turn/' + id, () => h.tick(), warm)
  }
  assert.ok(m.closed)
  if (!warm) accept(h.completed[0])
}
function summary(rows) {
  const wall = rows.map((r) => r.wall).sort((a, b) => a - b)
  const p = (q) => wall[Math.ceil(wall.length * q) - 1]
  const total = (k) => rows.reduce((t, r) => t + r[k], 0)
  const cpuUs = total('thread')
  return {
    n: rows.length,
    cpuUs,
    meanCpuUs: Math.round(cpuUs / rows.length),
    p50: p(0.5),
    p95: p(0.95),
    peak: p(1),
    slowWall: wall.filter((t) => t > 20000).length,
    slowCpu: rows.filter((r) => r.thread > 20000).length,
    views: total('views'),
  }
}
try {
  Date.now = () => now
  if (!opt.only || opt.only === 'turn')
    for (let j = -2; j < trials; j++) for (const g of selected) single(g.id, j, j < 0)
  if (!opt.only || opt.only === 'launch')
    for (let j = -2; j < trials; j++) for (const g of competitive) season(g.id, j, j < 0)
  if (!opt.only || opt.only === 'busy') {
    for (const warm of [true, false]) {
      busy('house', 100, 'house', selected, warm)
      busy('expert', 100, 'expert', selected, warm)
    }
  }
} finally {
  ;[Date.now, Math.random] = saved
  for (const [g, v] of original) g.view = v
}
assert(counts.matches)
const results = Object.fromEntries([...probes].map(([k, v]) => [k, summary(v)]))
const report = { seed, trials, waves, ...counts, digest: digest.digest('hex'), results }
if (opt.check)
  assert.equal(
    report.digest,
    JSON.parse(readFileSync(opt.check, 'utf8')).digest,
    'Recorded decisions changed',
  )
if (opt.output) writeFileSync(opt.output, JSON.stringify(report, null, 2) + '\n')
console.log(counts, report.digest)
for (const phase of ['turn', 'launch', 'busy']) {
  const rows = Object.entries(results)
    .filter(([k]) => k.startsWith(phase + '/'))
    .sort((a, b) => b[1].p95 - a[1].p95)
  if (rows.length) console.table(Object.fromEntries(rows.slice(0, 8)))
}
