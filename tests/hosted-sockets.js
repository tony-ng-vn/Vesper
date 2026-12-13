// Actual local api/house.js server with browser-equivalent Origin, socket path,
// wire decoder, and synthetic guests. Never target a live deployment.
import { fork } from 'node:child_process'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import {
  mkdtempSync,
  cpSync,
  symlinkSync,
  writeFileSync,
  rmSync,
  mkdirSync,
  readdirSync,
} from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { io } from 'socket.io-client'
import { pathToFileURL } from 'node:url'
import { renewalDelay, seatRecovery } from '../public/renewal.js'
import { tableArrival } from '../public/plan.js'
import { seatsAt } from '../public/life.js'
import { catalog } from '../server/games.js'

const races = process.env.HOST_INTERRUPTS === '1'
const n = Number(process.argv[2] ?? (races ? 6 : 100))
if (races) assert.equal(n, 6)
assert.ok(Number.isInteger(n) && n >= 4 && n <= 100 && n % 2 === 0)
const pg = !!process.env.TEST_DATABASE_URL
assert.ok(!process.env.DATABASE_URL)
if (pg) {
  const url = new URL(process.env.TEST_DATABASE_URL)
  assert.equal(url.hostname, 'localhost')
  assert.equal(url.username, 'bench')
  assert.equal(url.searchParams.get('host'), dirname(tmpdir()))
  assert.ok(/\/vesper-pg\.[a-zA-Z0-9]+$/.test(dirname(tmpdir())))
}
const key = randomBytes(32).toString('hex')
const build = resolve(process.argv[3] || '.')
const { onStream, wire, bookFormat, installCatalog } = await import(
  pathToFileURL(join(build, 'public/stream.js'))
)
const compact = bookFormat && process.env.HOST_CATALOG !== '0'
const expected = JSON.parse(JSON.stringify(catalog()))
const replay = process.env.HOST_SCHEDULE === 'replay'
const scheduled = replay || process.env.HOST_SCHEDULE === '1'
const restore = process.env.HOST_RESEAT !== '0'
// Deterministic offset samples let us replay the same renewal wave against
// different codecs. Replay omits the 38 s common dwell, preserving offsets.
let seed = 0x6471938
const offsets = Array.from({ length: n }, () =>
  renewalDelay(() => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }),
)
function summary(values) {
  if (!values.length) return { n: 0 }
  values.sort((a, b) => a - b)
  const q = (p) => values[Math.ceil(p * values.length) - 1]
  return { n: values.length, median: q(0.5), p95: q(0.95), max: q(1) }
}
const clients = [],
  workers = []
const games = [
  'crown',
  ...catalog()
    .filter((g) => !g.solo && g.id !== 'crown' && g.id !== 'eclipse')
    .map((g) => g.id),
].slice(0, n / 2)
assert.equal(games.length, n / 2)
const root = mkdtempSync(join(tmpdir(), 'api-host-'))
const archive = join(root, 'api/house.js')
const result = {
  clients: n,
  games: games.length,
  mode: pg ? 'postgres' : 'preview',
  wire,
  schedule: replay ? 'replay' : scheduled ? 'full' : 'burst',
  restore,
  books: { compact: 0, legacy: 0, reused: 0 },
  unexpected: 0,
  phases: {},
}
let phase, at, sockets
const now = () => Math.round(performance.now())
function begin(name) {
  phase = name
  at = now()
  result.phases[name] = {
    appRx: 0,
    appTx: 0,
    receipts: 0,
    receiptBytes: 0,
    reviewBytes: 0,
    events: {},
    eventBytes: {},
  }
  sockets = new Map(clients.map((c) => [c.tcp, c.tcp.bytesRead]))
}
async function end() {
  await delay(130)
  const p = result.phases[phase]
  p.ms = now() - at
  p.tcpRx = [...sockets].reduce((sum, [s, before]) => sum + s.bytesRead - before, 0)
  console.error(phase, p.ms, p.appRx, p.tcpRx, p.receiptBytes)
}
async function until(check, where) {
  const limit = now() + 45000
  while (!check()) {
    assert.equal(result.unexpected, 0)
    assert.ok(now() < limit, 'Timeout ' + where)
    await delay(12)
  }
}
async function start() {
  for (let i = 0; i < (pg ? 2 : 1); i++) {
    const worker = fork(new URL('./hosted-socket-worker.js', import.meta.url), [], {
      env: {
        ...process.env,
        FIXTURE_HOUSE: archive,
        DATABASE_URL: pg ? process.env.TEST_DATABASE_URL : '',
        PORT: '0',
        VESPER_SAVE_KEY: key,
      },
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    })
    workers.push(worker)
    const [{ port }] = await once(worker, 'message', { signal: AbortSignal.timeout(20000) })
    worker.url = 'http://127.0.0.1:' + port
  }
}
async function stop() {
  for (const c of clients) c.retired = true
  await Promise.all(
    workers.splice(0).map(async (p) => {
      if (p.exitCode != null || p.signalCode != null) return
      const stopped = once(p, 'exit')
      p.kill('SIGKILL')
      await stopped
    }),
  )
  for (const c of clients) c.close()
}
const options = (origin) => ({
  transports: ['websocket'],
  path: '/api/house',
  addTrailingSlash: false,
  extraHeaders: { Origin: origin },
  autoConnect: false,
  forceNew: true,
  reconnection: false,
})
async function checkStatus() {
  const endpoint = workers[0].url + '/api/house'
  const response = await fetch(endpoint)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), {
    game: 'Vesper',
    transport: 'websocket',
    storage: pg ? 'postgresql' : 'encrypted-browser-checkpoint',
  })
  const poll = await fetch(endpoint + '?EIO=4&transport=polling')
  assert.equal(poll.status, 400)
  await poll.body.cancel()
}
async function rejectWrongOrigin() {
  const c = io(workers[0].url, options('https://wrong.invalid'))
  try {
    const refused = once(c, 'connect_error', { signal: AbortSignal.timeout(5000) })
    c.connect()
    await refused
    result.rejectedOrigin = !c.connected
  } finally {
    c.close()
  }
}
function open(i, old, cold = false, pause = false) {
  const url = workers[(i + (old && !cold ? 1 : 0)) % workers.length].url
  const auth = { wire, token: old?.token, receipt: old?.s.receipt }
  if (compact) auth.book = cold ? bookFormat : old?.auth.book || bookFormat
  const c = io(url, { ...options(url), auth })
  c.games = old && !cold ? old.games : {}
  c.i = i
  c.game = games[Math.floor(i / 2)]
  c.chair = seatsAt(c.game)[i % 2].id
  c.updates = 0
  c.sendCommand = (verb, data = {}) => c.emit('do', { verb, owner: c.s.me.id, ...data })
  c.on('disconnect', () => {
    if (!c.retired) result.unexpected++
  })
  c.on('connect_error', () => {
    result.unexpected++
  })
  c.on('welcome', (value) => {
    const response = value.catalog ? 'legacy' : value.book ? 'compact' : 'reused'
    assert.equal(response, compact ? (old && !cold ? 'reused' : 'compact') : 'legacy')
    result.books[response]++
    if (compact) {
      installCatalog(c.games, c.auth, value)
      assert.deepEqual(Object.values(c.games), expected)
    } else assert.deepEqual(value.catalog, expected)
    c.token = value.token
    c.opened = now()
  })
  c.on('reviewSaved', (item) => {
    c.saved = item
  })
  onStream(c, (name, value) => {
    if (name === 'people') c.people = value
    if (name === 'state') {
      c.s = value
      c.updates++
      c.first ??= now()
      if (value.me.rest === c.chair) c.reached ??= now()
      c.onState?.(value)
    }
  })
  c.connect()
  const engine = c.io.engine
  engine.once('open', () => {
    c.tcp = engine.transport.ws._socket
    assert.ok(c.tcp)
    if (pause) c.tcp.pause()
    sockets.set(c.tcp, 0)
    if (c.tcp && engine.transport.ws.extensions) result.extension = engine.transport.ws.extensions
  })
  for (const [event, name] of [
    ['packet', 'appRx'],
    ['packetCreate', 'appTx'],
  ])
    engine.on(event, (p) => {
      if (p.type !== 'message' || typeof p.data !== 'string') return
      const sample = result.phases[phase]
      const size = Buffer.byteLength(p.data) + 1
      sample[name] += size
      if (name !== 'appRx' || !p.data.startsWith('2[')) return
      const [kind, data] = JSON.parse(p.data.slice(1))
      sample.events[kind] = (sample.events[kind] || 0) + 1
      sample.eventBytes[kind] = (sample.eventBytes[kind] || 0) + size
      if (data?.receipt) {
        sample.receipts++
        sample.receiptBytes += data.receipt.length
      }
      if (kind === 'reviewSaved') sample.reviewBytes += size
    })
  clients[i] = c
}
async function admit(previous = [], cold = false) {
  for (let i = 0; i < n; i++) {
    open(i, previous[i], cold)
    if (i % 10 === 9) await delay(45)
  }
  await until(() => clients.every((c) => c.token && c.s && c.people?.length === n), 'admissions')
  assert.equal(new Set(clients.map((c) => c.s.me.id)).size, n)
  previous.forEach((old, i) => assert.ok(old.s.me.id === clients[i].s.me.id, 'wrong owner'))
}
function seated() {
  const expected = new Map(clients.map((c) => [c.s.me.id, c.chair]))
  return clients.every(
    (c) =>
      c.s.me.rest === c.chair &&
      c.people?.length === n &&
      c.people.every(
        (p) => p.rest === expected.get(p.id) && !('match' in p) && !('receipt' in p) && !('token' in p),
      ),
  )
}
function sit(c) {
  c.sendCommand('sit', { id: c.chair, auto: true, key: c.s.match.key })
}
async function exercise() {
  await start()
  await checkStatus()
  await rejectWrongOrigin()
  begin('admission')
  await admit()
  await end()
  if (races) {
    const { interruptions } = await import('./hosted-interruptions.js')
    result.games = 2
    result.schedule = 'interruptions'
    begin('interruptions')
    result.interruptions = await interruptions({ clients, open, pg, until })
    await end()
    assert.equal(result.unexpected, 0)
    console.log(JSON.stringify(result, null, 2))
    return
  }
  begin('arrival')
  for (const c of clients) c.sendCommand('move', tableArrival(c.game))
  await until(
    () =>
      clients.every((c) => c.people.some((p) => p.id === c.s.me.id && p.z === tableArrival(c.game).z)),
    'approach',
  )
  await end()
  begin('private')
  const hosts = clients.filter((c) => c.i % 2 === 0),
    visitors = clients.filter((c) => c.i % 2 === 1)
  hosts.forEach((c) => c.sendCommand('create', { game: c.game, mode: 'private' }))
  await until(() => hosts.every((c) => c.s.lobby), 'opening')
  visitors.forEach((c, i) => c.sendCommand('join', { code: hosts[i].s.lobby.key }))
  await until(() => clients.every((c) => c.s.match?.id === c.game), 'pairing')
  assert.equal(new Set(clients.map((c) => c.s.match.key)).size, n / 2)
  await end()
  begin('seating')
  clients.forEach(sit)
  await until(seated, 'seating')
  await end()
  begin('motion')
  clients.forEach((c) => c.sendCommand('gesture', { id: 'wave' }))
  await until(() => clients.every((c) => c.s.me.motion?.id === 'wave'), 'motion')
  await until(() => clients.every((c) => !c.s.me.motion), 'motion expiry')
  await end()
  begin('turn')
  const crown = clients[0]
  crown.sendCommand('act', { key: crown.s.match.key, seat: crown.s.match.seat, id: '7', rev: 0 })
  await until(() => crown.s.match.sealed === '7', 'sealed')
  assert.equal(clients[1].s.match.sealed, null)
  await end()
  begin('renewal')
  const previous = clients.slice()
  result.scheduled = scheduled
  result.needsSeat = 0
  if (scheduled) {
    await Promise.all(
      previous.map(async (c) => {
        const origin = replay ? at - 38000 : c.opened
        await delay(Math.max(0, origin + offsets[c.i] - now()))
        c.left = now()
        c.retired = true
        c.close()
        await delay(180)
        open(c.i, c)
        const next = clients[c.i]
        await until(() => next.s, 'renewal state')
        assert.ok(next.s.me.id === c.s.me.id, 'renewed identity')
        const request = seatRecovery().request(c.s, next.s, true)
        if (request) {
          result.needsSeat++
          if (restore) next.sendCommand('sit', request)
        }
      }),
    )
  } else {
    for (const c of previous) {
      c.left = now()
      c.retired = true
      c.close()
    }
    await delay(325)
    await admit(previous)
    result.needsSeat = clients.filter((c) => !c.s.me.rest).length
  }
  for (const c of clients) assert.ok(c.s.match?.key === previous[c.i].s.match.key, 'lost live match')
  assert.equal(clients[0].s.match.sealed, '7')
  assert.equal(clients[1].s.match.sealed, null)
  result.renewed = n
  await end()
  begin('reseat')
  if (!scheduled && restore)
    for (const c of clients) {
      const request = seatRecovery().request(previous[c.i].s, c.s, true)
      if (request) c.sendCommand('sit', request)
    }
  if (restore) await until(seated, 'reacquisition')
  else await until(() => clients.every((c) => c.people?.length === n), 'roster return')
  result.chairs = clients.filter((c) => c.s.me.rest === c.chair).length
  result.toStateMs = summary(clients.map((c) => c.first - previous[c.i].left))
  result.toSeatMs = summary(
    clients.filter((c) => c.reached != null).map((c) => c.reached - previous[c.i].left),
  )
  await end()
  begin('cold')
  const old = clients.slice()
  await stop()
  await start()
  await admit(old, true)
  const resumed = clients.filter((c) => c.s.match?.key === old[c.i].s.match.key)
  result.coldIdentities = n
  result.coldHumanMatches = resumed.length / 2
  assert.equal(result.coldHumanMatches, pg ? n / 2 : 0)
  if (pg) {
    assert.equal(clients[0].s.match.sealed, '7')
    assert.equal(clients[1].s.match.sealed, null)
  }
  await end()
  assert.equal(result.unexpected, 0)
  console.log(JSON.stringify(result, null, 2))
}
try {
  mkdirSync(join(root, 'api'))
  cpSync(join(build, 'api/house.js'), archive)
  mkdirSync(join(root, 'server'))
  for (const entry of readdirSync(join(build, 'server'), { withFileTypes: true })) {
    if (entry.isFile() && entry.name !== 'preview.js' && /^[a-z][a-z0-9-]*\.js$/.test(entry.name))
      cpSync(join(build, 'server', entry.name), join(root, 'server', entry.name))
  }
  writeFileSync(join(root, 'server/preview.js'), 'export default null\n')
  symlinkSync(join(build, 'public'), join(root, 'public'), 'dir')
  symlinkSync(join(build, 'node_modules'), join(root, 'node_modules'), 'dir')
  writeFileSync(join(root, 'package.json'), '{"type":"module"}')
  await exercise()
} finally {
  await stop()
  rmSync(root, { recursive: true, force: true })
}
