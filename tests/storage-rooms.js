// Run only with a fresh disposable TEST_DATABASE_URL on a local socket.
// Synthetic guests use the original protocol by default or the negotiated one with STORAGE_WIRE=1.
import { fork } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { randomUUID, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { dirname, resolve, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { openStore } from '../server/sqlite.js'
import { emptyHouse } from '../server/network.js'
const n = Number(process.argv[2] || 100)
assert.ok(n >= 4 && n <= 100 && n % 2 === 0)
const sqlite = process.env.STORAGE_SQLITE === '1'
const stream = process.env.STORAGE_WIRE === '1' ? await import('../public/stream.js') : null
const walking = !sqlite || process.env.STORAGE_WALK === '1'
const url = sqlite ? null : new URL(process.env.TEST_DATABASE_URL)
const actors = [],
  file = join(mkdtempSync(join(tmpdir(), 'rooms-')), 'save.sqlite')
if (!sqlite) {
  assert.equal(url.searchParams.get('host'), dirname(tmpdir()))
  assert.equal(url.hostname, 'localhost')
  assert.equal(url.username, 'bench')
} else {
  // Restore real profiles at the table. This isolates durable writes from
  // the cost of walking and broadcasting every guest's full roster.
  const seed = emptyHouse(),
    db = openStore(file)
  for (let i = 0; i < n; i++) {
    const id = randomUUID()
    actors.push(
      (seed.users[id] = {
        id,
        token: randomBytes(24).toString('hex'),
        x: i / n,
        z: walking ? 6 : 4,
        yaw: 0,
        color: i % 4,
        name: 'Guest ' + i,
        pieces: 3,
        wins: 0,
        allies: [],
        offers: [],
        open: false,
      }),
    )
  }
  db.commit(seed)
  db.close()
}
assert.ok(!process.env.DATABASE_URL)
const t0 = performance.now()
const workers = [],
  clients = []
const now = () => performance.now()
const summary = (a) => {
  if (!a.length) return { n: 0 }
  const values = [...a].sort((a, b) => a - b)
  const q = (p) => +values[Math.ceil(values.length * p) - 1].toFixed(2)
  return {
    n: a.length,
    median: q(0.5),
    p95: q(0.95),
    max: q(1),
    above20: a.filter((v) => v > 20).length,
  }
}
const sum = (x) => x.reduce((a, b) => a + b, 0)
const result = {
  workers: sqlite ? 1 : 2,
  storage: sqlite ? 'sqlite' : 'postgres',
  clients: n,
  mode: stream ? 'wire-' + stream.wire : 'legacy',
  matches: n / 2,
  officialMoves: 0,
  samples: {},
  disconnects: 0,
}
let wire, events, bytes
let phase = 'starting',
  t = now(),
  active = true
function start(name) {
  phase = name
  t = now()
  events = {}
  wire = { sent: 0, received: 0 }
  bytes = {}
}
async function end(extras = {}) {
  const durationMs = +(now() - t).toFixed(2)
  const db = (
    await Promise.all(
      workers.map(async (p) => {
        const reply = once(p, 'message')
        p.send('statistics')
        return (await reply)[0]
      }),
    )
  ).flat()
  const stat = {
    durationMs,
    ...extras,
    wire,
    events,
    bytes,
    db: {
      sent: sum(db.map((q) => q.sent || 0)),
      received: sum(db.map((q) => q.received || 0)),
      transactions: summary(db.filter((v) => v.tag === 'transaction').map((v) => v.ms)),
      writes: db.filter((q) => q.tag === 'writeHouse').length,
      revisionsBytes: sum(db.map((q) => q.bytes || 0)),
    },
  }
  result.samples[phase] = stat
  console.error(
    phase,
    durationMs + 'ms',
    'wire rx',
    wire.received,
    'sql tx',
    stat.db.sent,
    'elapsed',
    Math.round(now() - t0),
  )
}
async function until(predicate, name) {
  const limit = now() + 60000
  for (;;) {
    if (result.disconnects) throw Error('Socket disconnected during ' + phase)
    if (predicate()) return
    if (now() > limit) throw Error('Timeout in ' + phase + ' ' + name)
    await sleep(8)
  }
}
async function launch(dir) {
  const p = fork('server/index.js', [], {
    cwd: dir,
    execArgv: ['--import', resolve('tests/storage-metrics.js')],
    env: {
      ...process.env,
      PORT: 0,
      VESPER_PREVIEW: '0',
      DATABASE_URL: url?.href || '',
      VESPER_SAVE: file,
    },
    stdio: ['ignore', 'pipe', 'inherit', 'ipc'],
  })
  workers.push(p)
  const line = (await once(p.stdout, 'data'))[0].toString().trim()
  assert.match(line, /^Vesper listening \d+$/)
  p.url = 'http://127.0.0.1:' + line.split(' ').at(-1)
}
function add(index, token) {
  const c = io(workers[index % workers.length].url, {
    auth: {
      token: token ?? actors[index]?.token,
      wire: stream?.wire,
    },
    forceNew: true,
    autoConnect: false,
    transports: ['websocket'],
    reconnection: false,
  })
  clients.push(c)
  c.on('welcome', (w) => (c.token = w.token))
  c.do = (verb, data = {}) => c.emit('do', { verb, owner: c.s.me.id, ...data })
  c.on('disconnect', () => {
    if (active && !c.retired) result.disconnects++
  })
  function people(list) {
    c.people = list
    if (phase === 'walking' && c.s && c.finish == null) {
      const own = list.find((p) => p.id === c.s.me.id)
      if (own?.z === 4) c.finish = now()
    }
  }
  function state(s) {
    c.s = s
    if (c.at == null && c.ready?.(s)) c.at = now()
  }
  if (stream)
    stream.onStream(c, (event, data) => {
      if (event === 'people') people(data)
      if (event === 'state') state(data)
    })
  else {
    c.on('people', people)
    c.on('state', state)
  }
  c.on('records', (r) => {
    c.records = r.rows
    if (c.at == null) c.at = now()
  })
  c.connect()
  for (const [evt, key] of [
    ['packet', 'received'],
    ['packetCreate', 'sent'],
  ]) {
    c.io.engine.on(evt, (p) => {
      if (p.type !== 'message' || typeof p.data !== 'string') return
      const offset = p.data.indexOf('["')
      const tag = offset >= 0 ? p.data.slice(offset + 2, p.data.indexOf('"', offset + 2)) : 'wire'
      const size = Buffer.byteLength(p.data) + 1
      wire[key] += size
      events[tag] = (events[tag] || 0) + 1
      bytes[tag] = (bytes[tag] || 0) + size
    })
  }
  return c
}
function stage(c, ready) {
  c.ready = ready
  c.at = null
  c.start = now()
}
function timings(group = clients) {
  return summary(group.map((c) => c.at - c.start))
}
async function ready(group = clients) {
  await until(() => group.every((c) => c.at != null), 'guest confirmations')
}
async function verifyRecords(foreign, prefix = '') {
  start(prefix + (foreign ? 'foreign' : 'reviews'))
  clients.forEach((c, i) => {
    stage(c, null)
    c.records = null
    c.do('records', { key: clients[(i + (foreign ? 2 : 0)) % n].s.match.key })
  })
  await ready()
  for (const c of clients) {
    if (foreign) assert.equal(c.records.length, 0)
    else {
      assert.equal(c.records.length, 1)
      const row = c.records[0]
      assert.equal(row.moves, 14)
      assert.equal(row.events.length, 7)
      assert.ok(row.events.every((e) => e.seat === c.s.match.seat))
      assert.equal(row.events.map((e) => e.id).join(''), '7654321')
    }
  }
  await end({ ack: timings() })
}
async function pauseAtTable(name) {
  if (process.env.STORAGE_IDLE !== '1') return
  start(name + 'Settle')
  await sleep(320)
  await end()
  start(name)
  await sleep(1250)
  await end()
}
async function restoreWorkers() {
  // Keep credentials in memory only. Kill every owner process before
  // reconnecting these same guests on the opposite workers.
  const seats = clients
    .map((c) => {
      assert.ok(c.token)
      c.retired = true
      return { token: c.token, id: c.s.me.id, key: c.s.match.key, seat: c.s.match.seat }
    })
    .reverse()
  await Promise.all(
    workers.map(async (p) => {
      const stopped = once(p, 'exit')
      p.kill('SIGKILL')
      await stopped
    }),
  )
  for (const c of clients) c.close()
  workers.length = clients.length = 0
  start('recovery')
  await launch(process.argv[3] || '.')
  if (!sqlite) await launch(process.argv[4] || process.argv[3] || '.')
  for (const [i, guest] of seats.entries()) {
    const c = add(i, guest.token)
    stage(c, (s) => !!s.me)
    if (i % 10 === 9) await sleep(60)
  }
  await ready()
  await until(() => clients.every((c) => c.people?.length === n), 'new presence')
  for (const [i, c] of clients.entries()) {
    assert.equal(c.s.me.id, seats[i].id)
    assert.equal(c.s.match.key, seats[i].key)
    assert.equal(c.s.match.seat, seats[i].seat)
    assert.equal(c.s.match.over, true)
    assert.equal(c.s.me.ledger.crown.moves, 7)
    assert.equal(c.s.me.ledger.crown.draws, 1)
  }
  await end({ ack: timings() })
  await verifyRecords(false, 'recovered-')
  await verifyRecords(true, 'recovered-')
  assert.equal(result.disconnects, 0)
  result.reconnected = n
}
async function exercise() {
  await launch(process.argv[3] || '.')
  if (!sqlite) await launch(process.argv[4] || process.argv[3] || '.')
  start('admission')
  for (let i = 0; i < n; i++) {
    const c = add(i)
    stage(c, (s) => !!s.me)
    if (i % 10 === 9) await sleep(60)
  }
  await ready()
  await until(() => clients.every((c) => c.people?.length === n), 'complete presence')
  assert.equal(new Set(clients.map((c) => c.s.me.id)).size, n)
  await end({ ack: timings() })
  start('idle')
  await sleep(1250)
  await end()
  if (walking) {
    start('walking')
    let final
    for (let i = 0; i < 16; i++) {
      if (i === 15) final = now()
      clients.forEach((c, j) => c.do('move', { x: j / n, z: 4 + (15 - i) * 0.1, yaw: i * 0.1 }))
      await sleep(78)
    }
    await until(
      () => clients.every((c) => c.people.length === n && c.people.every((p) => p.z === 4)),
      'latest step',
    )
    await end({
      lastStep: summary(clients.map((c) => c.finish - final)),
      commands: n * 16,
    })
  }
  const hosts = clients.filter((_, i) => i % 2 === 0),
    visitors = clients.filter((_, i) => i % 2 === 1)
  start('private')
  for (const c of hosts) {
    stage(c, (s) => !!s.lobby)
    c.do('create', { game: 'crown', mode: 'private' })
  }
  await ready(hosts)
  await end({ ack: timings(hosts) })
  start('invite')
  hosts.forEach((c, i) => {
    stage(visitors[i], (s) => s.invitations?.some((v) => v.key === c.s.lobby.key))
    c.do('invite', { key: c.s.lobby.key, to: visitors[i].s.me.id })
  })
  await ready(visitors)
  await end({ ack: timings(visitors) })
  start('join')
  clients.forEach((c) => stage(c, (s) => !!s.match))
  visitors.forEach((c, i) => c.do('join', { code: hosts[i].s.lobby.key, invited: true }))
  await ready()
  assert.equal(new Set(hosts.map((c) => c.s.match.key)).size, n / 2)
  for (let i = 0; i < hosts.length; i++) assert.equal(hosts[i].s.match.key, visitors[i].s.match.key)
  await end({ ack: timings() })
  await pauseAtTable('turnPause')
  start('match')
  const turns = [],
    moves = []
  for (let rev = 0; rev < 7; rev++) {
    const began = now()
    for (const c of clients) {
      const m = c.s.match
      assert.ok(m.play && m.rev === rev)
      stage(c, (s) => s.match?.rev > rev || s.match?.over)
      c.do('act', { key: m.key, id: String(7 - rev), seat: m.seat, rev })
    }
    await ready()
    moves.push(...clients.map((c) => c.at - c.start))
    turns.push(now() - began)
    result.officialMoves += n
  }
  for (const c of clients) {
    assert.equal(c.s.match.winner, -1)
    assert.equal(c.s.me.ledger.crown.draws, 1)
    assert.equal(c.s.me.ledger.crown.moves, 7)
  }
  await end({ ack: summary(moves), rounds: summary(turns) })
  await pauseAtTable('resultPause')
  await verifyRecords(false)
  await verifyRecords(true)
  assert.equal(result.disconnects, 0)
  if (process.env.STORAGE_RECOVER === '1') await restoreWorkers()
  if (sqlite) {
    active = false
    const proc = workers[0],
      stopped = once(proc, 'exit')
    proc.kill('SIGKILL')
    await stopped
    const restored = openStore(file)
    try {
      for (const [i, c] of clients.entries()) {
        const user = c.s.me.id
        const key = c.s.match.key
        assert.equal(restored.data.users[user].match, key)
        assert.equal(restored.data.users[user].ledger.crown.moves, 7)
        const rows = restored.records({ user, key })
        assert.equal(rows.length, 1)
        assert.equal(rows[0].header.moves, 14)
        assert.deepEqual(restored.records({ user, key: clients[(i + 2) % n].s.match.key }), [])
      }
      result.restored = n
    } finally {
      restored.close()
    }
  }
  result.totalMs = Math.round(now() - t0)
  console.log(JSON.stringify(result, null, 2))
}
try {
  await exercise()
} finally {
  active = false
  for (const c of clients) c.close()
  await Promise.all(
    workers.map(async (p) => {
      if (p.signalCode !== null || p.exitCode !== null) return
      const exited = once(p, 'exit')
      p.kill('SIGTERM')
      await exited
    }),
  )
  rmSync(dirname(file), { recursive: true, force: true })
}
