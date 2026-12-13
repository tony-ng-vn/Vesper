import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { readFileSync } from 'node:fs'
import { delay, root, output } from './local.mjs'
import { withHouse } from './storage-local.mjs'
import pg from 'pg'
const { onStream, wire } = await import(join(root, 'public/stream.js'))
const total = +process.env.GUESTS || 24
assert.ok(total > 0 && total % 2 === 0 && total <= 100)
const url = new URL(process.env.TEST_DATABASE_URL)
assert.equal(url.hostname, 'localhost')
assert.equal(url.username, 'bench')
assert.equal(url.pathname, '/postgres')
assert.equal(url.searchParams.get('host'), dirname(tmpdir()))
assert.match(dirname(tmpdir()), /\/vesper-pg\.[a-zA-Z0-9]+$/)
const client = new pg.Client({ connectionString: url.href })
await client.connect()
const info = {}
try {
  await withHouse(async (conn) => {
    const guests = [],
      errors = []
    const poll = async (fn) => {
      const until = Date.now() + 25000
      while (!fn()) {
        assert.deepStrictEqual(errors, [])
        assert.ok(Date.now() < until, 'Waiting for ' + fn)
        await delay(15)
      }
    }
    const joinGuest = () => {
      const socket = io(conn.url, {
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
        auth: { wire },
      })
      const g = { socket }
      guests.push(g)
      onStream(socket, (label, data) => {
        if (label === 'state') g.state = data
        if (label === 'people') g.roster = data
      })
      for (const k of ['notice', 'disconnect', 'connect_error'])
        socket.on(k, (v) => errors.push(k + ' ' + v))
    }
    const leases = async () => {
      const { rows } = await client.query(
        "SELECT body->'online' AS peers,pg_current_wal_insert_lsn() AS loc FROM vesper_house WHERE id=1",
      )
      const peers = rows[0].peers
      assert.equal(Object.keys(peers).length, total)
      for (const g of guests) assert.ok(peers[g.state.me.id]?.until > Date.now())
      const slots = new Map()
      for (const { owner, until } of Object.values(peers)) {
        if (!slots.has(owner)) slots.set(owner, new Set())
        slots.get(owner).add(until)
      }
      assert.equal(slots.size, 2)
      return { loc: rows[0].loc, groups: [...slots.values()].map((v) => v.size), peers }
    }
    try {
      info.began = Date.now()
      const gap = +process.env.GAP || 320
      const burst = +process.env.BURST || 2
      assert.ok(Number.isInteger(burst) && burst > 0)
      while (guests.length < total) {
        if (guests.length) await delay(gap)
        for (let i = 0; i < burst && guests.length < total; i++) joinGuest()
      }
      await poll(() => guests.every((g) => g.state && g.roster?.length === total))
      await conn.quiet()
      conn.mark('start')
      const pre = await leases()
      info.idle = Date.now()
      await delay(+process.env.RESIDENCE || 11000)
      info.end = Date.now()
      conn.mark('quiet')
      info.idleSocket = conn.phases.quiet
      const after = await leases()
      info.wal = +(
        await client.query('SELECT pg_wal_lsn_diff($1::pg_lsn,$2::pg_lsn) AS delta', [
          after.loc,
          pre.loc,
        ])
      ).rows[0].delta
      info.groups = [pre.groups, after.groups]
      for (const [id, p] of Object.entries(pre.peers)) {
        assert.equal(p.id, after.peers[id].id)
        assert.equal(p.owner, after.peers[id].owner)
        assert.ok(p.until < after.peers[id].until)
      }
      const host = guests[0]
      host.socket.emit('do', { verb: 'name', name: 'Bell Keeper', owner: host.state.me.id })
      await poll(() =>
        guests.every((g) => g.roster.find((v) => v.id === host.state.me.id)?.name === 'Bell Keeper'),
      )
      assert.deepStrictEqual(errors, [])
      info.notified = Date.now() - info.end
    } finally {
      for (const g of guests) g.socket.close()
    }
  })
} finally {
  await client.end()
}
const workers = [0, 1].map((i) => JSON.parse(readFileSync(join(output, 'probe-' + i + '.json'))))
const entries = workers
  .flatMap((s) => s.entries)
  .filter(([key, at]) => info.idle <= at && at <= info.end)
const count = (name) => entries.filter((v) => v[0] === name).length
console.log(
  JSON.stringify({
    name: process.env.STORAGE_VISIT,
    total,
    ms: info.end - info.idle,
    admission: info.idle - info.began,
    notified: info.notified,
    idleSocket: info.idleSocket.total,
    wal: info.wal,
    groups: info.groups,
    bytes: entries.reduce((n, v) => n + v[2] + v[3], 0),
    writes: count('exchange'),
    lock: count('lock'),
    recv: count('receive'),
    cpu: workers.reduce((n, v) => n + v.cpu, 0),
    pg: workers.some((v) => v.backendMs == null) ? null : workers.reduce((n, v) => n + v.backendMs, 0),
  }),
)
