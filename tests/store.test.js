import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as nextTurn, setTimeout as delay } from 'node:timers/promises'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commitQueue } from '../server/store.js'
import { openStore } from '../server/sqlite.js'
import { emptyHouse, house } from '../server/network.js'

function setup(t, coalesce = false) {
  const dir = mkdtempSync(join(tmpdir(), 'commit-queue-'))
  const path = join(dir, 'test.sqlite')
  const disk = openStore(path)
  let transactions = 0
  t.after(() => {
    disk.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const data = emptyHouse(),
    h = house(data, new Map(), null, false, coalesce ? () => queue.roster() : undefined)
  const store = {
    commit(state, completed) {
      disk.commit(state, completed)
      transactions++
    },
    records: disk.records,
  }
  const log = []
  const queue = commitQueue(store, data, h, (peer, name, value) => {
    log.push({ user: peer.user, name, value, transactions })
    peer[name] = value
  })
  function enter() {
    const peer = {
      emit(name, value) {
        queue.emit(peer, name, value)
      },
      send(verb, body = {}) {
        h.receive(peer, { owner: peer.user, verb, ...body })
        queue.stage(verb === 'move')
      },
    }
    h.connect(peer)
    queue.stage()
    return peer
  }
  return { queue, path, log, enter, data, transactions: () => transactions }
}

test('one movement burst sends one complete fresh roster per connection', async (t) => {
  const { enter, transactions, log, queue } = setup(t, true)
  const a = enter(),
    b = enter()
  for (let j = 0; j < 20; j++) a.send('move', { x: 0, z: 5 - j / 20, yaw: 0.1 })
  b.send('move', { x: 0, z: 4, yaw: 0.15 })
  assert.equal(log.length, 0)
  queue.flush()
  assert.equal(log.filter((e) => e.name === 'people').length, 0)
  await delay(55)
  assert.equal(transactions(), 1)
  assert.equal(log.filter((e) => e.name === 'people').length, 2)
  assert.deepEqual(a.people, b.people)
  assert.deepEqual(
    a.people.map((p) => p.z),
    [4.05, 4],
  )
  assert.ok(a.people.every((p) => !p.token && !p.ledger && !p.match))
})

test('a position update cannot acknowledge an earlier transfer before its durable revision', async (t) => {
  const { queue, enter, transactions, log, path } = setup(t)
  const a = enter(),
    b = enter()
  assert.equal(log.length, 0)
  await nextTurn()
  assert.equal(transactions(), 1)
  assert.ok(log.every((item) => item.transactions === 1))
  log.length = 0
  a.send('gift', { to: b.user })
  b.send('move', { x: 0, z: 4, yaw: 0 })
  assert.equal(log.length, 0)
  assert.equal(transactions(), 1)
  assert.equal(a.state.me.pieces, 3)
  queue.flush()
  assert.equal(a.state.me.pieces, 2)
  assert.equal(b.state.me.pieces, 4)
  assert.ok(log.every((item) => item.transactions === 2))
  const back = openStore(path)
  try {
    assert.equal(back.data.users[b.user].pieces, 4)
    assert.equal(back.data.users[b.user].z, 4)
  } finally {
    back.close()
  }
  await nextTurn()
  assert.equal(transactions(), 2)
})

test('one burst preserves private sealed ranks, legal history and one settlement', (t) => {
  const { queue, data, enter, transactions, log, path } = setup(t)
  const a = enter(),
    b = enter(),
    observer = enter()
  for (const guest of [a, b]) guest.send('move', { x: 0, z: 4, yaw: 0 })
  a.send('create', { game: 'crown', mode: 'private' })
  b.send('join', { code: data.users[a.user].lobby })
  const key = data.users[a.user].match
  assert.ok(key)
  for (let rev = 0; rev < 7; rev++) {
    const cmd = { key, rev, id: String(7 - rev) }
    a.send('act', cmd)
    a.send('act', cmd)
    b.send('act', cmd)
  }
  assert.equal(transactions(), 0)
  assert.equal(log.length, 0)
  // A read forms a boundary and must observe the just-finished game.
  a.send('records', { key })
  assert.equal(transactions(), 1)
  assert.equal(a.records.rows[0].moves, 14)
  assert.deepEqual(
    a.records.rows[0].events.map((e) => e.id),
    ['7', '6', '5', '4', '3', '2', '1'],
  )
  observer.send('records', { key })
  assert.deepEqual(observer.records.rows, [])
  for (const item of log) {
    if (item.name !== 'state' || !item.value.match) continue
    const m = item.value.match
    if (item.user === b.user) assert.equal(m.sealed, null)
  }
  const first = log.find(
    (item) => item.name === 'state' && item.user === a.user && item.value.match?.sealed === '7',
  )
  assert.equal(first.value.match.rev, 0)
  assert.deepEqual(first.value.match.score, [0, 0])
  assert.equal(first.value.match.over, false)
  assert.equal(b.state.me.ledger.crown.draws, 1)
  queue.flush()
  const back = openStore(path)
  try {
    assert.equal(back.records({ user: a.user }).length, 1)
    assert.equal(back.data.users[a.user].ledger.crown.moves, 7)
    assert.deepEqual(back.records({ user: observer.user, key }), [])
  } finally {
    back.close()
  }
})

test('a failed SQLite writer never releases queued views or resumes on uncommitted state', (t) => {
  const { queue, enter, log, path } = setup(t)
  const other = openStore(path)
  try {
    other.commit(emptyHouse())
  } finally {
    other.close()
  }
  const guest = enter()
  assert.throws(queue.flush, /Another writer/)
  assert.deepEqual(log, [])
  assert.throws(queue.flush, /Another writer/)
  assert.throws(() => guest.send('move', { x: 0, z: 4, yaw: 1 }), /Another writer/)
  assert.equal(log.length, 0)
  const back = openStore(path)
  try {
    assert.deepEqual(back.data.users, {})
  } finally {
    back.close()
  }
})
