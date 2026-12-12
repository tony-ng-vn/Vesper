// Synthetic same-turn season workload. No external database or transport.
// In worker mode include in-process JSON encode/decode at each commit.
// In preview mode use actual encrypted receipts and verify recovery.
import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { house, emptyHouse } from '../server/network.js'
import { receipts } from '../server/vault.js'
import { createSeason } from '../server/survival.js'
const opt = Object.fromEntries(process.argv.slice(2).map((k) => k.slice(2).split('=')))
const rounds = Number(opt.rounds || 8),
  mode = opt.mode || 'worker',
  games = (opt.games || 'goats,mill,five,blind,crown,stairs').split(',')
assert(['worker', 'local', 'preview'].includes(mode))
const vault = mode === 'preview' ? receipts('a'.repeat(64)) : undefined
const worker = mode === 'worker',
  sweep = worker ? 125 : 120
const digest = createHash('sha256'),
  reports = {}
const [realRandom, realNow] = [Math.random, Date.now]
let now = Date.UTC(2026, 11, 12, 18)
function cpu() {
  const { user, system } = process.threadCpuUsage()
  return user + system
}
function run(id, r) {
  let seed = 29997 + r
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
  let db = emptyHouse(),
    sockets = new Map(),
    h = house(db, sockets, vault, worker, mode === 'local' ? () => {} : undefined),
    emitted = 0,
    bytes = 0
  const socket = {
    emit(k, x) {
      if (k === 'state') {
        this.state = structuredClone(x)
        bytes += Buffer.byteLength(JSON.stringify(x))
        emitted++
      }
    },
  }
  h.connect(socket)
  const user = socket.user
  db.users[user].season = 't'
  const t = (db.seasons.t = {
    ...createSeason([db.users[user]], { count: 8, group: false, playlist: [id] }),
    key: 't',
  })
  let elapsed = 0,
    used = 0,
    totalBytes = 0,
    recordBytes = 0,
    peak = 0,
    writes = 0,
    ticks = 0,
    receipts = 0
  const completed = []
  function operate(cb) {
    const c = cpu(),
      start = performance.now()
    cb()
    if (worker) h.publish()
    assert(h.changed())
    const raw = vault ? '' : JSON.stringify(db)
    // Model the cost of encoding each newly settled record exactly once.
    const records = JSON.stringify(h.completed)
    const serial = worker ? JSON.parse(raw) : null
    const wall = performance.now() - start
    used += cpu() - c
    elapsed += wall
    peak = Math.max(peak, wall)
    if (!vault) {
      totalBytes += Buffer.byteLength(raw)
      recordBytes += Buffer.byteLength(records)
      writes++
    }
    for (const row of h.completed) {
      if (!row.owners.every((k) => k === null)) continue
      assert.equal(row.header.reason, 'completed')
      assert.ok(row.body.events.every((e) => e.after && e.before.legal.includes(e.id)))
      completed.push(row)
    }
    h.completed.length = 0
    h.clean()
    if (serial) {
      db = serial
      h = house(db, sockets, vault, worker)
    }
    if (vault) {
      receipts = Math.max(receipts, socket.state.receipt.length)
      const restored = emptyHouse()
      assert.equal(vault.recover(restored, db.users[user].token, socket.state.receipt).id, user)
      assert.equal(restored.users[user].match, db.users[user].match)
    }
  }
  emitted = bytes = 0
  operate(() => h.receive(socket, { verb: 'ready', key: t.key }))
  const first = elapsed,
    initialBytes = totalBytes,
    initialEvents = emitted
  assert(socket.state.match)
  assert.equal(socket.state.season.tables.length, 4)
  const other = () =>
    db.seasons.t.matches.map((k) => db.matches[k]).filter((m) => !m.ids.includes(user))
  while (other().some((m) => !m.closed)) {
    assert(++ticks < 60)
    now += sweep
    operate(() => h.tick())
  }
  assert.equal(other().length, 3)
  if (!vault) assert.equal(completed.length, 3)
  if (r < 0) return
  digest.update(
    JSON.stringify([
      id,
      other().map(({ s }) => [s.names, s.round, s.score, s.winner]),
      completed.map((row) => row.body.events.map(({ ms, ...event }) => event)),
    ]),
  )
  ;(reports[id] ??= []).push({
    first,
    peak,
    elapsed,
    cpu: used / 1000,
    initialBytes,
    totalBytes,
    recordBytes,
    ticks,
    initialEvents,
    emitted,
    bytes,
    writes,
    receipts,
  })
}
try {
  Date.now = () => now
  for (let r = -2; r < rounds; r++) for (const g of games) run(g, r)
} finally {
  Date.now = realNow
  Math.random = realRandom
}
const summary = {}
for (const [k, list] of Object.entries(reports)) {
  const mean = (field) => list.reduce((s, v) => s + v[field], 0) / list.length
  const median = (field) => list.map((s) => s[field]).sort((x, y) => x - y)[Math.floor(list.length / 2)]
  summary[k] = {
    firstMs: +median('first').toFixed(3),
    peakMs: +median('peak').toFixed(3),
    totalMs: +median('elapsed').toFixed(3),
    meanCpuMs: +mean('cpu').toFixed(3),
    initialStates: mean('initialEvents'),
    avgWrites: mean('writes'),
    initialKb: Math.round(mean('initialBytes') / 1024),
    avgKb: Math.round(mean('totalBytes') / 1024),
    recordKb: Math.round(mean('recordBytes') / 1024),
    maxAwaitMs: Math.max(...list.map((s) => s.ticks)) * sweep,
    firstOver20: list.filter((s) => s.first > 20).length,
    peakOver20: list.filter((s) => s.peak > 20).length,
  }
}
const result = { mode, rounds, summary, hash: digest.digest('hex'), reports }
if (opt.output) writeFileSync(opt.output, JSON.stringify(result, null, 2) + '\n')
console.table(summary)
