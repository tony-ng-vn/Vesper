// Force an interleaving without timing sleeps. The store sees a single
// pending lock and a separate pending COMMIT. No connection is opened.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as nextTurn } from 'node:timers/promises'
import pg from 'pg'
import { house, emptyHouse } from '../server/network.js'
import { attachDatabase } from '../server/postgres.js'

function fixture(t, rollback = false) {
  const lock = Promise.withResolvers()
  const release = Promise.withResolvers()
  const saving = Promise.withResolvers()
  const commit = Promise.withResolvers()
  const resolved = Promise.withResolvers()
  const writes = []
  let saved = emptyHouse(),
    pending
  const client = {
    async query(sql, values) {
      if (sql.includes('FOR UPDATE')) {
        lock.resolve()
        await release.promise
        return { rows: [{ stamp: String(writes.length), snapshot: JSON.stringify(saved) }] }
      }
      if (sql.includes('UPDATE vesper_house')) {
        pending = JSON.parse(values[1])
        writes.push(pending)
        return { rows: [{ stamp: String(writes.length), socket: null }] }
      }
      if (sql === 'COMMIT' && pending) {
        saving.resolve()
        await commit.promise
        if (rollback) throw Error('Fixture commit rejected')
        saved = pending
        pending = null
        if (writes.length === 2) resolved.resolve()
      }
      if (sql === 'ROLLBACK') pending = null
      return { rows: [] }
    },
    release() {},
  }
  t.mock.method(pg, 'Pool', function FixturePool() {
    return {
      on() {},
      async connect() {
        return client
      },
    }
  })
  t.mock.method(globalThis, 'setInterval', () => ({ unref() {} }))
  let open
  attachDatabase(
    {
      on(name, fn) {
        assert.equal(name, 'connection')
        open = fn
      },
    },
    house,
    emptyHouse,
  )
  function join() {
    const handlers = {}
    const peer = {
      messages: [],
      handshake: { auth: {} },
      on(name, fn) {
        handlers[name] = fn
      },
      emit(name, body) {
        this.messages.push([name, body])
      },
      conn: {
        close() {
          resolved.resolve()
        },
      },
      send(verb, body) {
        handlers.do({ verb, ...body })
      },
    }
    open(peer)
    return peer
  }
  return { lock, release, saving, commit, resolved, writes, join }
}

test(
  'Commands arriving during the house lock join its ordered revision, later work waits for the next commit',
  { timeout: 10000 },
  async (t) => {
    const f = fixture(t)
    const a = f.join()
    await f.lock.promise
    const b = f.join()
    a.send('name', { name: 'North' })
    b.send('name', { name: 'South' })
    a.send('move', { x: 0, z: 6, yaw: 0 })
    a.send('move', { x: 0, z: 5, yaw: 0 })
    a.send('training', { enabled: true })
    f.release.resolve()
    await f.saving.promise
    assert.equal(a.messages.length + b.messages.length, 0)
    const initial = Object.values(f.writes[0].users)
    assert.deepEqual(
      initial.map((p) => p.name),
      ['North', 'South'],
    )
    assert.equal(initial[0].z, 5)
    assert.equal(initial[0].training, true)
    const [north, south] = initial.map((p) => p.id)
    a.send('gift', { owner: north, to: south })
    b.send('gift', { owner: north, to: north })
    f.commit.resolve()
    await f.resolved.promise
    await nextTurn()
    assert.equal(f.writes.length, 2)
    assert.deepEqual([f.writes[1].users[north].pieces, f.writes[1].users[south].pieces], [2, 4])
    for (const [peer, owner] of [
      [a, north],
      [b, south],
    ]) {
      const states = peer.messages.filter(([name]) => name === 'state').map(([, s]) => s)
      assert.ok(states.length)
      assert.ok(states.every((s) => s.me.id === owner))
      assert.equal(states[0].me.pieces, 3)
      assert.equal(states.at(-1).me.pieces, owner === north ? 2 : 4)
    }
  },
)

test(
  'A burst beyond the lock-fill cap drains in order without adopting a stale movement pointer',
  { timeout: 10000 },
  async (t) => {
    const f = fixture(t)
    const a = f.join()
    await f.lock.promise
    // The connect and these stale commands leave one space in the first
    // revision. Guest commands are still validated by the ordinary house.
    for (let i = 0; i < 126; i++) a.send('name', { owner: 'not-this-guest', name: 'Wrong' })
    a.send('move', { x: 0, z: 6, yaw: 0 })
    a.send('training', { enabled: true })
    a.send('move', { x: 0, z: 5, yaw: 0 })
    f.release.resolve()
    await f.saving.promise
    const [first] = Object.values(f.writes[0].users)
    assert.notEqual(first.name, 'Wrong')
    assert.equal(first.z, 6)
    assert.ok(!first.training)
    assert.equal(a.messages.length, 0)
    f.commit.resolve()
    await f.resolved.promise
    await nextTurn()
    assert.equal(f.writes.length, 2)
    assert.equal(f.writes[1].users[first.id].z, 5)
    assert.equal(f.writes[1].users[first.id].training, true)
  },
)

test(
  'A rejected PostgreSQL commit exposes no welcome, movement or private state',
  { timeout: 10000 },
  async (t) => {
    t.mock.method(console, 'error', () => {})
    const f = fixture(t, true)
    const a = f.join()
    await f.lock.promise
    const b = f.join()
    b.send('name', { name: 'West' })
    f.release.resolve()
    await f.saving.promise
    f.commit.resolve()
    await f.resolved.promise
    await nextTurn()
    assert.equal(f.writes.length, 1)
    assert.equal(a.messages.length + b.messages.length, 0)
  },
)
