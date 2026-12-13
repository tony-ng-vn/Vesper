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

test('An evolving scoreboard stays private through reconnects, switched owners, withdrawals and a new draw', () => {
  const send = createDelivery()
  const a = client(send),
    b = client(send),
    legacy = client(send, 4)
  const season = {
    key: 'ABCD',
    phase: 'main',
    day: 1,
    running: true,
    members: Array.from({ length: 12 }, (_, i) => ({
      id: 'member-' + i,
      name: 'Guest ' + i,
      seed: i + 1,
      pieces: 5,
    })),
    tables: [{ score: [0, 0], names: ['Guest 0', 'Guest 1'] }],
    ready: [],
    sheet: { desk: null },
  }
  const state = { now: 0, me: { id: 'a' }, season }
  const check = (peer, s) => {
    peer.send('state', s)
    assert.deepEqual(peer.state, JSON.parse(JSON.stringify(s)))
  }
  for (let n = 0; n < 60; n++) {
    state.now++
    season.tables[0].score[n % 2]++
    if (n === 5) season.members[0].pieces++
    if (n === 6) season.sheet.desk = { report: 'One private observation' }
    if (n === 9) season.ready.push('member-1')
    if (n === 14) season.bottom = ['member-7', 'member-4']
    if (n === 16) delete season.bottom
    if (n === 21) season.ready.length = 0
    check(a, state)
    check(legacy, state)
    check(b, { ...state, me: { id: 'b' }, season: { ...season, sheet: { desk: null } } })
  }
  assert.ok(a.bytes * 4 < legacy.bytes)
  assert.deepEqual(a.snapshots[0].season.tables[0].score, [1, 0])
  assert.equal(b.state.season.sheet.desk, null)
  a.send('welcome', {})
  check(a, state)
  check(a, { ...state, me: { id: 'b' }, season: { ...season, sheet: null } })
  check(a, { ...state, season: null })
  check(a, { ...state, season: { key: 'EFGH', tables: [] } })
})

test('Twelve seats reconstruct the whole private sheet through every roster and table edit', () => {
  const publish = createDelivery()
  const current = client(publish)
  const old = client(publish, 5)
  const members = Array.from({ length: 12 }, (_, n) => ({
    id: 'f08b342f-1ed8-4c14-b393-0cf1a453c7' + String(n).padStart(2, '0'),
    name: 'Guest ' + (n % 3),
    seed: n + 1,
  }))
  const makeTable = (n) => ({
    names: ['Guest ' + n, 'Guest ' + (n + 1)],
    score: [0, 0],
    game: 'crown',
    over: false,
    deadline: 42000,
  })
  const season = {
    key: 'room-A',
    members,
    ready: [],
    waiting: [],
    online: [],
    tables: Array.from({ length: 6 }, (_, i) => makeTable(i)),
    sheet: {
      stage: 'heat',
      last: { balances: members.map(({ seed }) => ({ seed, points: 0 })) },
      desk: null,
    },
  }
  const frame = {
    now: 0,
    me: { id: members[0].id, pieces: 4 },
    season,
    match: { key: 'one', rev: 1, score: [0, 0], sealed: false, strip: [], private: 'Mine' },
  }
  const tape = []
  const send = () => {
    const snapshot = copy(frame)
    tape.push(snapshot)
    current.send('state', frame)
    old.send('state', frame)
    assert.deepEqual(current.state, snapshot)
    assert.deepEqual(old.state, snapshot)
  }
  send()
  for (let step = 0; step < 120; step++) {
    frame.now++
    // Rotate the roster during the same update as the referenced IDs.
    if (step % 7 === 0) members.unshift(members.pop())
    if (step % 17 === 0) season.tables.reverse()
    const row = season.tables[step % season.tables.length]
    row.score[step % 2]++
    row.deadline = step % 3 ? frame.now + 950 : null
    if (step === 17) season.tables.length = 2
    if (step === 44) season.tables.push(makeTable(8))
    season.online = members.slice(step % 5).map((m) => m.id)
    season.ready = members.slice(0, step % 12).map((m) => m.id)
    season.waiting = season.online.filter((id) => !season.ready.includes(id))
    if (step % 16 === 0) season.ready.push('late-resident')
    if (step === 27) delete season.sheet.desk
    if (step === 30) season.sheet.desk = { private: 'mine' }
    if (step === 31) season.sheet.desk.private = 'new note'
    if (step === 50) season.sheet = null
    if (step === 62) season.sheet = { stage: 'last', desk: null }
    if (step === 82) season.key = 'next'
    if (step === 85) current.send('welcome', {})
    if (step === 20) frame.match.strip.push('one')
    if (step === 60) delete frame.match.private
    if (step === 66) frame.match = null
    if (step === 69) frame.match = { key: 'two', rev: 1 }
    if (step === 78) frame.me.id = members[1].id
    frame.me.pieces = step % 5
    send()
  }
  // UI change detectors keep older frames to decide which effects to play.
  assert.deepEqual(current.snapshots, tape)
  assert.ok(current.bytes * 4 < old.bytes)
})

test('Afterimage round trips the exact pair menu and changed legal sets for both readers', () => {
  const deliver = createDelivery()
  const current = client(deliver)
  const older = client(deliver, 6)
  const options = []
  for (let a = 1; a <= 5; a++)
    for (let b = a + 1; b <= 6; b++)
      options.push({ id: String((a - 1) * 10 + b - 1), label: a + ' + ' + b })
  const send = (actions) => {
    const frame = { me: { id: 'a' }, match: { id: 'memory', key: 'key', actions } }
    for (const c of [older, current]) {
      c.send('state', frame)
      assert.deepEqual(c.state, frame)
    }
  }
  send([{ id: 'turn', label: 'Show shared cards' }])
  send(options)
  assert.ok(older.bytes > current.bytes + 300)
  send(options.slice(1))
  send([...options].reverse())
  current.send('welcome', {})
  send(options)
  assert.deepEqual(current.snapshots[1].match.actions, options)
})
