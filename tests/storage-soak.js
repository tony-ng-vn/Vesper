// Synthetic local endurance and calendar tests. No account, message, token,
// game ID, command payload or database path appears in the progress stream.
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import pg from 'pg'
import { onStream, wire } from '../public/stream.js'
import { clear } from '../public/plan.js'

function setting(key, fallback, min, max) {
  const n = Number(process.env[key] ?? fallback)
  assert.ok(Number.isInteger(n) && n >= min && n <= max, key + ' outside its supported range')
  return n
}
const n = setting('SOAK_CLIENTS', 100, 4, 100)
assert.equal(n % 2, 0)
const days = setting('SOAK_VIRTUAL_DAYS', 0, 0, 7)
const seconds = setting('SOAK_SECONDS', 45, 15, 18000)
const period = setting('SOAK_PERIOD', 120, 20, 300)
const sqlite = process.env.STORAGE_SQLITE === '1'
assert.ok(!process.env.DATABASE_URL)
const url = sqlite ? null : new URL(process.env.TEST_DATABASE_URL)
if (url) {
  assert.equal(url.hostname, 'localhost')
  assert.equal(url.username, 'bench')
  assert.equal(url.searchParams.get('host'), dirname(tmpdir()))
  assert.ok(/\/vesper-pg\.[a-zA-Z0-9]+$/.test(dirname(tmpdir())))
}
const root = mkdtempSync(join(tmpdir(), 'soak-'))
const file = join(root, 'session.sqlite')
const start = performance.now()
const elapsed = () => Math.round(performance.now() - start)
const workers = [],
  clients = [],
  positions = []
const stats = {
  cycles: 0,
  decisions: 0,
  duplicateSubmissions: 0,
  staleSubmissions: 0,
  completed: 0,
  timeouts: 0,
  recoveredTimeouts: 0,
  reopens: 0,
  interruptedSeats: 0,
  unexpectedDisconnects: 0,
  walkCommands: 0,
  rosterChecks: 0,
  privateReviews: 0,
  foreignDenied: 0,
  wireReceived: 0,
  wireSent: 0,
}
const db = sqlite ? null : new pg.Client({ connectionString: url.href })
let day = 0,
  failed,
  rosterLatest,
  expectedTimeout,
  began
function log(phase, fields = {}) {
  console.log(JSON.stringify({ phase, elapsedMs: elapsed(), day, stats, ...fields }))
}
function check() {
  if (failed) throw Error(failed)
}
async function until(predicate, label, timeout = 60000) {
  const deadline = elapsed() + timeout
  for (;;) {
    check()
    if (predicate()) return
    if (elapsed() > deadline) throw Error('Timed out during ' + label)
    await wait(16)
  }
}
async function boot() {
  for (let i = 0; i < (sqlite ? 1 : 2); i++) {
    const child = fork('server/index.js', [], {
      execArgv: [
        '--import',
        resolve('tests/storage-soak-probe.js'),
        '--expose-gc',
        '--max-old-space-size=256',
      ],
      env: {
        ...process.env,
        DATABASE_URL: url?.href || '',
        PORT: '0',
        VESPER_PREVIEW: '0',
        VESPER_SAVE: file,
        FIXTURE_DAY: String(day),
      },
      stdio: ['ignore', 'pipe', 'inherit', 'ipc'],
    })
    workers.push(child)
    child.once('exit', () => {
      if (!child.retired) failed = 'unexpected worker exit'
    })
    const [line] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(60000) })
    const greeting = line.toString().trim()
    assert.match(greeting, /^Vesper listening \d+$/)
    child.url = 'http://127.0.0.1:' + greeting.split(' ').at(-1)
  }
}
async function shutdown(hard) {
  for (const c of clients) c.retired = true
  await Promise.all(
    workers.splice(0).map(async (child) => {
      child.retired = true
      if (child.exitCode != null || child.signalCode != null) return
      const retired = once(child, 'exit')
      child.kill(hard ? 'SIGKILL' : 'SIGTERM')
      const fallback = setTimeout(() => child.kill('SIGKILL'), 5000).unref()
      await retired
      clearTimeout(fallback)
    }),
  )
  for (const c of clients) c.close()
}
function seat(i, token, worker = (i + day) % workers.length) {
  const c = io(workers[worker].url, {
    forceNew: true,
    autoConnect: false,
    reconnection: false,
    transports: ['websocket'],
    auth: { wire, token },
  })
  clients[i] = c
  c.slot = i
  c.worker = worker
  c.sendCommand = (verb, extra = {}) => c.emit('do', { verb, owner: c.s.me.id, ...extra })
  c.on('welcome', (payload) => {
    c.token = payload.token
  })
  c.on('records', (r) => {
    c.review = r
  })
  c.on('disconnect', () => {
    if (c.retired) return
    stats.unexpectedDisconnects++
    failed = 'unexpected disconnection'
  })
  c.on('connect_error', () => {
    failed = 'connection error'
  })
  onStream(c, (event, payload) => {
    if (event === 'state') c.s = payload
    if (event === 'people') {
      c.people = payload
      c.lastRoster = elapsed()
    }
  })
  c.connect()
  for (const [evt, key] of [
    ['packet', 'wireReceived'],
    ['packetCreate', 'wireSent'],
  ]) {
    c.io.engine.on(evt, (p) => {
      if (p.type === 'message' && typeof p.data === 'string')
        stats[key] += Buffer.byteLength(p.data) + 1
    })
  }
  return c
}
async function openAll() {
  const previous = clients.map((c) => ({ token: c.token, id: c.s.me.id }))
  for (let i = 0; i < n; i++) {
    seat(i, previous[i]?.token)
    if (i % 10 === 9) await wait(70)
  }
  await until(() => clients.every((c) => c.token && c.s && c.people?.length === n), 'admission')
  assert.equal(new Set(clients.map((c) => c.s.me.id)).size, n, 'unique owners')
  previous.forEach(({ id }, i) => assert.ok(clients[i].s.me.id === id, 'wrong restored owner'))
  stats.reopens += previous.length
}
function allPositions() {
  const expected = new Map(clients.map((c, i) => [c.s.me.id, positions[i]]))
  for (const c of clients) {
    if (c.people?.length !== n) return false
    const seen = new Set()
    for (const p of c.people) {
      if (seen.has(p.id)) return false
      seen.add(p.id)
      const target = expected.get(p.id)
      if (
        !target ||
        p.x !== target.x ||
        p.z !== target.z ||
        p.yaw !== target.yaw ||
        p.playing ||
        p.busy
      )
        return false
      if ('ledger' in p || 'token' in p || 'match' in p) throw Error('private roster fields')
    }
  }
  stats.rosterChecks += clients.length
  return true
}
async function walk() {
  for (let step = 0; step < 5; step++) {
    rosterLatest = elapsed()
    for (const [i, c] of clients.entries()) {
      const target = { x: i / n, z: 4 + (4 - step) / 10, yaw: ((stats.cycles + step) % 6) * 0.2 }
      assert.ok(clear(target.x, target.z, false))
      positions[i] = target
      c.sendCommand('move', target)
      stats.walkCommands++
    }
    await wait(90)
  }
  await until(allPositions, 'floor convergence')
  return Math.max(...clients.map((c) => c.lastRoster - rosterLatest))
}
function act(c, rev) {
  c.sendCommand('act', { key: c.s.match.key, seat: c.s.match.seat, rev, id: String(7 - rev) })
}
async function tables(group, invite) {
  const hosts = group.filter((_, i) => i % 2 === 0),
    guests = group.filter((_, i) => i % 2)
  for (const c of hosts) c.sendCommand('create', { mode: 'private', game: 'crown' })
  await until(() => hosts.every((c) => c.s.lobby), 'private tables')
  if (invite) {
    hosts.forEach((c, i) => c.sendCommand('invite', { key: c.s.lobby.key, to: guests[i].s.me.id }))
    await until(
      () => guests.every((c, i) => c.s.invitations.some((v) => v.key === hosts[i].s.lobby.key)),
      'targeted invitations',
    )
  }
  guests.forEach((c, i) => c.sendCommand('join', { code: hosts[i].s.lobby.key, invited: invite }))
  await until(() => group.every((c) => c.s.match?.play), 'pairing')
  assert.equal(new Set(hosts.map((c) => c.s.match.key)).size, hosts.length)
  hosts.forEach((c, i) => assert.ok(c.s.match.key === guests[i].s.match.key, 'wrong pair'))
}
async function reopen(i) {
  const old = clients[i],
    m = old.s.match
  old.retired = true
  old.close()
  const c = seat(i, old.token, (old.worker + 1) % workers.length)
  await until(() => c.s?.match && c.people?.length === n, 'mid-round reentry')
  assert.ok(c.s.me.id === old.s.me.id && c.s.match.key === m.key, 'wrong restored seat')
  assert.equal(c.s.match.sealed, '7')
  assert.equal(c.s.match.deadline, m.deadline)
  act(c, 0)
  stats.duplicateSubmissions++
  stats.interruptedSeats++
}
async function reviews(foreign) {
  clients.forEach((c, i) => {
    c.review = null
    const key = clients[(i + (foreign ? 2 : 0)) % n].s.match.key
    c.sendCommand('records', { key })
  })
  await until(() => clients.every((c) => c.review), 'private reviews')
  for (const c of clients) {
    const rows = c.review.rows
    if (foreign) {
      assert.equal(rows.length, 0)
      stats.foreignDenied++
    } else {
      assert.equal(rows.length, 1)
      assert.equal(rows[0].moves, 14)
      assert.equal(rows[0].events.map((e) => e.id).join(''), '7654321')
      assert.ok(
        rows[0].events.every((e) => e.seat === c.s.match.seat),
        'foreign seat in review',
      )
      stats.privateReviews++
    }
  }
}
async function leave(group) {
  for (const c of group) c.sendCommand('dismiss', { key: c.s.match.key })
  await until(() => group.every((c) => !c.s.match), 'leave')
}
async function play() {
  const hosts = clients.filter((_, i) => i % 2 === 0)
  await tables(clients, true)
  const began = elapsed()
  for (const a of hosts) {
    act(a, 0)
    act(a, 0)
    stats.duplicateSubmissions++
  }
  await until(() => hosts.every((c) => c.s.match.sealed === '7'), 'first seal')
  for (let i = 1; i < n; i += 2) assert.equal(clients[i].s.match.sealed, null)
  // On consecutive cycles move one seat to the other worker and back.
  // Replacing a different even seat every time would empty worker zero.
  await reopen((Math.floor(stats.cycles / 2) * 2) % n)
  for (let rev = 0; rev < 7; rev++) {
    for (const [i, c] of clients.entries()) {
      if (!rev && i % 2 === 0) continue
      if (rev === 1 && i % 2 === 0) {
        act(c, 0)
        stats.staleSubmissions++
      }
      act(c, rev)
    }
    await until(() => clients.every((c) => c.s.match.rev === rev + 1), 'turn ' + rev)
    stats.decisions += n
  }
  const duration = elapsed() - began
  for (const c of clients) {
    assert.equal(c.s.match.winner, -1)
    assert.equal(c.s.me.ledger.crown.draws, stats.cycles + 1)
  }
  await reviews(false)
  await reviews(true)
  stats.completed += n / 2
  await leave(clients)
  await until(allPositions, 'final public positions')
  return duration
}
async function setClock() {
  const i = (stats.cycles * 2) % n
  const pair = clients.slice(i, i + 2)
  await tables(pair, false)
  const [a, b] = pair
  const { deadline, key } = a.s.match
  assert.equal(deadline, b.s.match.deadline)
  assert.ok(deadline - a.s.now > 80000)
  act(a, 0)
  await until(() => a.s.match.sealed === '7', 'timed seal')
  expectedTimeout = { deadline, key, i }
}
async function validateClock(cold) {
  const { deadline, key, i } = expectedTimeout
  const a = clients[i],
    b = clients[i + 1]
  if (!cold) {
    await wait(Math.max(0, deadline - Date.now() - 1200))
    assert.ok((!a.s.match.over && !b.s.match.over) || Date.now() >= deadline, 'early decision')
  }
  await until(() => a.s.match?.over && b.s.match?.over, 'timeout')
  for (const c of [a, b]) {
    assert.ok(c.s.match.key === key, 'wrong timeout key')
    assert.equal(c.s.match.winner, 0)
    assert.ok(c.s.now >= deadline, 'server settled before cutoff')
    c.review = null
    c.sendCommand('records', { key })
  }
  const delay = Math.max(a.s.now, b.s.now) - deadline
  await until(() => a.review && b.review, 'timeout records')
  assert.equal(a.review.rows[0].reason, 'timeout')
  assert.equal(b.review.rows[0].reason, 'timeout')
  assert.equal(a.review.rows[0].events[0].id, '7')
  assert.equal(b.review.rows[0].events[0].type, 'timeout')
  if (cold) stats.recoveredTimeouts++
  else stats.timeouts++
  await leave([a, b])
  expectedTimeout = null
  log(cold ? 'offline-timeout' : 'live-timeout', { serverMsAfterCutoff: delay })
}
async function sample(extra = {}) {
  const samples = await Promise.all(
    workers.map(async (p) => {
      const response = once(p, 'message', { signal: AbortSignal.timeout(30000) })
      p.send('snapshot')
      return (await response)[0]
    }),
  )
  for (const p of samples) {
    if (p.rss > 512 * 1024 * 1024 || p.heapAfter > 192 * 1024 * 1024)
      throw Error('worker memory bound exceeded')
    if ((p.resources.TCPSocketWrap || 0) > n / workers.length + 10)
      throw Error('worker appears to retain connections')
  }
  let storage
  if (db) {
    const {
      rows: [r],
    } = await db.query(
      'SELECT (SELECT count(*)::int FROM vesper_records) AS records,(SELECT count(*)::int FROM vesper_outbox) AS pending, pg_database_size(current_database())::bigint AS bytes',
    )
    storage = { records: r.records, pending: r.pending, bytes: +r.bytes }
  } else {
    const disk = new DatabaseSync(file, { readOnly: true })
    try {
      storage = {
        records: disk.prepare('SELECT count(*) AS n FROM vesper_records').get().n,
        bytes: statSync(file).size,
      }
    } finally {
      disk.close()
    }
  }
  assert.equal(storage.records, stats.completed + stats.timeouts + stats.recoveredTimeouts)
  assert.ok(storage.bytes < 768 * 1024 * 1024, 'test database size bound exceeded')
  if (storage.pending > n * 10) throw Error('undelivered queue too large')
  log('sample', { samples, storage, runnerRss: process.memoryUsage().rss, ...extra })
}
// PostgreSQL timestamps use its own wall clock, independent from the
// application clock jumps. Observe the actual outbox sweep before exit.
async function drain() {
  const started = elapsed()
  const pending = async () => {
    const result = await db.query('SELECT count(*)::int AS n FROM vesper_outbox')
    return result.rows[0].n
  }
  const initial = await pending()
  let remaining = initial
  while (remaining && elapsed() - started < 110000) {
    await wait(1000)
    check()
    remaining = await pending()
  }
  log('outbox-drain', { initial, remaining, waitedMs: elapsed() - started })
  assert.equal(remaining, 0, 'stale messages outlived their sweep period')
}
async function main() {
  if (db) await db.connect()
  log('start', {
    mode: sqlite ? 'sqlite' : 'postgres',
    clients: n,
    clock: days ? 'virtual' : 'real',
    days,
    seconds: days ? null : seconds,
    period,
    wire,
  })
  await boot()
  await openAll()
  began = elapsed()
  for (;;) {
    const cycleStart = elapsed()
    const walkMs = await walk()
    const gameMs = await play()
    stats.cycles++
    await wait(500)
    await sample({ walkMs, gameMs })
    if (days) {
      await setClock()
      await shutdown(true)
      day++
      await boot()
      await openAll()
      await validateClock(true)
      await until(allPositions, 'restored positions')
      if (day >= days) break
    } else {
      const stopAt = began + seconds * 1000
      if (stats.cycles % 10 === 1 && stopAt - elapsed() > 110000 && period >= 105) {
        await setClock()
        await validateClock(false)
      }
      const wake = Math.min(stopAt, cycleStart + period * 1000)
      await wait(Math.max(0, wake - elapsed()))
      await until(allPositions, 'quiet positions')
      if (stopAt - elapsed() < 15000) break
    }
  }
  await wait(400)
  if (db && process.env.SOAK_DRAIN === '1') await drain()
  await sample()
  check()
  log('complete', { activeMs: elapsed() - began, simulatedJumpMs: day * 86400000 })
}
const limit = setTimeout(
  () => {
    log('limit')
    for (const child of workers) child.kill('SIGKILL')
    process.exit(2)
  },
  days ? 1800000 : (seconds + 180) * 1000,
)
try {
  await main()
} catch (e) {
  log('failed', {
    error: e.name,
    where: e.stack
      ?.split('\n')
      .filter((s) => s.includes('storage-soak.js:'))
      .map((s) => s.split('storage-soak.js:')[1]),
  })
  throw e
} finally {
  clearTimeout(limit)
  await shutdown(false)
  if (db) await db.end()
  rmSync(root, { recursive: true, force: true })
}
