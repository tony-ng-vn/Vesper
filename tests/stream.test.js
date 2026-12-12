import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import assert from 'node:assert/strict'
import { createDelivery } from '../server/stream.js'
import { onStream, wire } from '../public/stream.js'

// Make the same JSON boundary as a real Socket.IO connection, without
// depending on transport timings or the choice of internal field names.
function client(deliver, version = wire) {
  const events = new EventEmitter()
  const peer = {
    bytes: 0,
    messages: [],
    snapshots: [],
    handshake: { auth: { wire: version } },
    emit(event, body) {
      const json = JSON.stringify(body)
      this.bytes += Buffer.byteLength(json)
      this.messages.push(event)
      events.emit(event, JSON.parse(json))
    },
    send(event, value) {
      deliver(this, event, value)
    },
  }
  onStream(events, (label, data) => {
    peer[label] = data
    peer.snapshots.push(data)
  })
  return peer
}

const guest = (id) => ({
  id,
  name: 'Player ' + id,
  color: 1,
  x: 0,
  z: 7,
  yaw: 0,
  rest: null,
  holding: null,
  busy: false,
  playing: false,
  motion: null,
})
const copy = (v) => JSON.parse(JSON.stringify(v))

test('movement, names, seats, gestures and roster order reconstruct exactly without mutating prior frames', () => {
  const send = createDelivery()
  const a = client(send),
    b = client(send),
    old = client(send, 1)
  const before = Array.from({ length: 100 }, (_, i) => guest(i))
  let list = before
  const publish = () => {
    for (const p of [a, b, old]) {
      p.send('people', list)
      assert.deepEqual(p.people, list)
    }
  }
  publish()
  for (let i = 0; i < 80; i++) {
    list = list.map((p) => (p.id === i ? { ...p, x: Math.sin(i), z: i / 3, yaw: -i - 1 } : p))
    publish()
  }
  assert.ok(a.bytes * 30 < old.bytes)
  assert.equal(a.snapshots.length, 81)
  assert.deepEqual(a.snapshots[0], before)
  list = list.map((v, i) =>
    i < 20
      ? {
          ...v,
          name: '무지개',
          color: 3,
          holding: 'tea',
          playing: true,
          busy: true,
          rest: 'chair-' + i,
          motion: { id: 'toast', at: 73 },
        }
      : v,
  )
  publish()
  const beforeNoOp = a.bytes
  list = copy(list)
  publish()
  assert.equal(a.bytes, beforeNoOp)
  list = [...list.slice(2).reverse(), guest(100), guest(101)]
  publish()
  list = list.slice(0, 15)
  publish()
  list = []
  publish()
  assert.ok(old.messages.every((name) => name === 'people'))
})

test('two seats, mutable hands, reconnect, rotating receipts and no-change acknowledgements stay private', () => {
  const deliver = createDelivery()
  const seats = [client(deliver), client(deliver)]
  const players = ['A', 'B'].map((id) => ({
    me: { ...guest(id), ledger: {}, offers: [], history: [] },
    lobby: null,
    match: { key: 'one', hand: [id], sealed: false },
    available: [],
    invitations: [],
    receipt: 'claim-' + id,
    season: null,
    now: 120,
  }))
  for (let i = 0; i < 2; i++) seats[i].send('state', players[i])
  const initial = copy(players)
  for (let i = 0; i < 2; i++) {
    const player = players[i],
      seat = seats[i]
    player.match.hand.pop()
    player.match.sealed = true
    player.me.ledger.crown = { moves: 1 }
    player.now++
    seat.send('state', player)
    assert.deepEqual(seat.state, player)
    assert.deepEqual(seat.snapshots[0], initial[i])
    player.receipt += '-second'
    player.now++
    seat.send('state', player)
    seat.send('state', player)
    assert.equal(seat.snapshots.length, 4)
    assert.deepEqual(seat.state, player)
    player.match = null
    player.me.history.push('finished')
    seat.send('state', player)
    assert.deepEqual(seat.state, player)
    seat.send('welcome', { token: 'new' })
    seat.send('state', players[1 - i])
    assert.deepEqual(seat.state, players[1 - i])
    assert.equal(seat.messages.at(-1), 'state')
  }
  const legacy = client(deliver, 999)
  legacy.send('state', players[0])
  legacy.send('state', players[0])
  assert.deepEqual(legacy.messages, ['state', 'state'])
})
test('membership edits preserve simultaneous motion on both sides of a gap and never reuse stale receipts', () => {
  const send = createDelivery(),
    p = client(send),
    old = client(send, 2)
  let list = Array.from({ length: 100 }, (_, i) => guest(i))
  const check = () => {
    for (const c of [p, old]) {
      c.send('people', list)
      assert.deepEqual(c.people, list)
    }
  }
  check()
  const first = p.people
  p.bytes = old.bytes = 0
  for (let turn = 0; turn < 300; turn++) {
    const before = p.people
    const snapshot = copy(before)
    list = list.slice()
    const index = (turn * 29) % list.length
    const count = turn % 3
    list.splice(index, count, ...Array.from({ length: 2 - count }, (_, i) => guest(100 + 2 * turn + i)))
    const a = turn % list.length,
      b = list.length - 1
    list[a] = { ...list[a], x: Math.cos(turn), yaw: turn * 0.12345 }
    list[b] = { ...list[b], busy: !list[b].busy }
    check()
    assert.deepEqual(before, snapshot)
  }
  assert.ok(p.bytes * 20 < old.bytes)
  assert.deepEqual(
    first,
    Array.from({ length: 100 }, (_, i) => guest(i)),
  )
  const state = { me: { id: 'a' }, now: 1, receipt: 'x'.repeat(32000) }
  p.send('state', state)
  const bytes = p.bytes
  p.send('state', { ...state, now: 2 })
  assert.equal(p.state.receipt, state.receipt)
  assert.ok(p.bytes - bytes < 100)
  const changed = { ...state, receipt: 'y'.repeat(32000) }
  p.send('state', changed)
  assert.deepEqual(p.state, changed)
  p.send('state', { ...state, receipt: undefined })
  assert.equal('receipt' in p.state, false)
  p.send('welcome', { token: 'again' })
  p.send('state', changed)
  assert.deepEqual(p.state, changed)
})
test('one hundred disjoint middle departures and returning owners do not retransmit bystanders', () => {
  const clientA = client(createDelivery())
  let list = Array.from({ length: 100 }, (_, i) => guest(i))
  clientA.send('people', list)
  const full = clientA.bytes
  for (let i = 0; i < 100; i++) {
    const [a, b, ...rest] = list
    const q = rest.splice(37, 1)[0]
    const updated = { ...rest[12], holding: 'tea', motion: { id: 'toast', at: 999 + i }, z: -9.66 }
    rest[12] = updated
    list = [b, ...rest, { ...q, busy: true }, { ...a, rest: 'seat-' + i }]
    clientA.send('people', list)
    assert.deepEqual(clientA.people, list)
  }
  // Two moves to the back plus a gesture should cost far less than 100 rosters.
  assert.ok(clientA.bytes < full * 6)
})
