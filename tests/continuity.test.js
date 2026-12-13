import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { emptyHouse, house } from '../server/network.js'
import { seatsAt, table } from '../public/plan.js'
import { catalog, start } from '../server/games.js'
import { starDeals } from '../server/star-deals.js'
import { practiceRoles } from '../public/practice.js'
import { playerRecord, decisions } from '../server/records.js'
import { receipts } from '../server/vault.js'

// Test the authoritative house at deterministic instants including expired
// turns, failed deliveries, leaves, same-token hand-offs and duplicate sends.
function run(t, preview = false) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  const sockets = new Map(),
    db = emptyHouse()
  const vault = preview ? receipts(randomBytes(32).toString('hex')) : null
  const h = house(db, sockets, vault)
  function connect(auth = {}) {
    const peer = {
      messages: [],
      notifications: [],
      records: [],
      states: [],
      emit(name, value) {
        value = structuredClone(value)
        if (name === 'state') {
          this.state = value
          this.states.push(value)
        }
        if (name === 'reviewSaved') this.records.push(value)
        if (name === 'welcome') this.token = value.token
        if (name === 'chat') this.messages.push(value)
        if (name === 'notice') this.notifications.push(value)
        if (name === 'people') this.people = value
        if (name === 'replaced') this.replaced = true
      },
      send(verb, data = {}) {
        h.receive(this, { verb, ...data })
      },
      act(id) {
        const { key, rev } = this.state.match
        this.send('act', { key, rev, id })
      },
      move(x = 0, z = 4) {
        this.send('move', { x, z, yaw: 0 })
      },
      host(opts = {}) {
        this.move()
        this.send('create', { game: 'crown', mode: 'private', ...opts })
        return this.state.lobby?.key
      },
      disconnect() {
        h.disconnect(this)
      },
      reconnect() {
        return connect({ token: this.token, receipt: this.state.receipt })
      },
    }
    h.connect(peer, auth)
    return peer
  }
  const advance = (ms) => {
    t.mock.timers.tick(ms)
    h.tick()
  }
  return { db, h, connect, sockets, advance, vault }
}

test('dismissing a match restores the standing view before a reload or preview checkpoint', (t) => {
  const { connect, vault } = run(t, true)
  const a = connect(),
    b = connect()
  const chair = seatsAt('crown').at(-1)
  a.move(0, 3)
  a.send('sit', { id: chair.id })
  a.send('move', { x: 0, z: 3, yaw: chair.yaw })
  a.send('create', { game: 'crown', mode: 'private' })
  b.send('join', { code: a.state.lobby.key })
  const key = a.state.match.key
  assert.equal(a.state.me.rest, chair.id)
  assert.equal(a.state.me.yaw, chair.yaw)
  a.send('resign', { key })
  a.send('dismiss', { key })
  const standing = (p) => assert.deepEqual([p.x, p.z, p.yaw], [0, 3, 0])
  assert.equal(a.state.me.rest, null)
  assert.equal(b.state.match.key, key)
  standing(a.state.me)
  standing(b.people.find((p) => p.id === a.user))
  standing(vault.recover(emptyHouse(), a.token, a.state.receipt))
  a.disconnect()
  standing(a.reconnect().state.me)
})

test('practice difficulty is validated, persisted, recorded and never inherited by a human duel', (t) => {
  const { connect, db, h } = run(t)
  let a = connect()
  const b = connect()
  for (const [skill, expected] of [
    ['expert', 'expert'],
    ['relaxed', 'relaxed'],
    ['other', 'house'],
    [undefined, 'house'],
  ]) {
    a.host({ mode: 'practice', skill })
    assert.equal(a.state.match.skill, expected)
    const key = a.state.match.key
    assert.equal(db.matches[key].s.skill, expected)
    a.disconnect()
    a = a.reconnect()
    assert.equal(a.state.match.skill, expected)
    a.send('resign', { key })
    assert.equal(h.completed.at(-1).header.skill, expected)
    a.send('dismiss', { key })
  }
  b.send('join', { code: a.host({ skill: 'expert' }) })
  assert.equal(a.state.match.skill, undefined)
  assert.equal(b.state.match.skill, undefined)
})

test('waiting room chat stays with its seats, including a guest joining from another room', (t) => {
  const { connect } = run(t)
  const a = connect(),
    b = connect(),
    bystander = connect()
  b.move(-4, 26)
  const key = a.host({ config: { count: 4 } })
  b.send('join', { code: key })
  a.send('chat', { channel: 'Here', text: 'Private table' })
  assert.equal(bystander.messages.length, 0)
  assert.equal(b.messages.at(-1)?.text, 'Private table')
  assert.equal(b.messages.at(-1).channel, 'Table')
  assert.equal(b.messages.at(-1).id, a.messages.at(-1).id)
  assert.ok(b.messages.at(-1).id)
  assert.equal(b.messages.at(-1).at, Date.now())
  // A form left open when the table disappeared must never fall back to a room.
  a.send('leaveLobby', { key })
  a.send('chat', { scope: key, channel: 'Here', text: 'Late table message' })
  assert.equal(bystander.messages.length, 0)
  a.send('chat', { to: b.user, text: 'A whisper' })
  assert.equal(b.messages.at(-1).text, 'A whisper')
  assert.equal(bystander.messages.length, 0)
  a.send('chat', { channel: 'House', text: 'Public message' })
  assert.deepEqual(
    bystander.messages.map((m) => m.text),
    ['Public message'],
  )
  b.disconnect()
  a.send('chat', { to: b.user, text: 'For offline guest' })
  assert.equal(a.messages.at(-1).text, 'Public message')
  assert.match(a.notifications.at(-1), /offline|unavailable/i)
})

test('direct invitations can be withdrawn, declined and expire without leaving stale rows', (t) => {
  const { connect, advance } = run(t)
  const a = connect(),
    b = connect(),
    c = connect()
  const code = a.host()
  const send = () => a.send('invite', { to: b.user, key: code })
  send()
  assert.deepEqual(a.state.lobby.sent, [{ id: b.user, until: Date.now() + 120000 }])
  assert.equal(a.state.now, Date.now())
  assert.equal(c.state.invitations.length, 0)
  assert.equal(c.state.available.length, 0)
  c.send('withdraw', { to: b.user, key: code })
  assert.equal(b.state.invitations.length, 1)
  a.send('withdraw', { to: b.user, key: code })
  assert.equal(b.state.invitations.length, 0)
  assert.equal(a.state.lobby.sent.length, 0)
  b.send('join', { code, invited: true })
  assert.equal(b.state.match, null)
  advance(1300)
  send()
  b.send('decline', { code })
  assert.equal(a.state.lobby.sent.length, 0)
  advance(1300)
  send()
  assert.equal(b.state.invitations.length, 1)
  advance(120000)
  assert.equal(b.state.invitations.length, 0)
  assert.equal(a.state.lobby.sent.length, 0)
  b.send('join', { code, invited: true })
  assert.equal(b.state.match, null)
})

test('only open seats are advertised and only the sender sees their invitation list', (t) => {
  const { connect } = run(t)
  let a = connect()
  const b = connect(),
    c = connect(),
    d = connect()
  const code = a.host({ config: { count: 3 }, mode: 'open' })
  b.send('join', { code })
  a.send('invite', { to: c.user, key: code })
  assert.equal(c.state.invitations.length, 1)
  assert.equal(b.state.lobby.sent.length, 0)
  a.disconnect()
  assert.equal(c.state.available.length, 0)
  assert.equal(c.state.invitations.length, 0)
  assert.deepEqual(b.state.lobby.online, [b.user])
  a = a.reconnect()
  assert.equal(c.state.invitations.length, 1)
  c.send('join', { code, invited: true })
  assert.equal(d.state.available.length, 0)
  assert.equal(a.state.lobby.sent.length, 0)
  assert.deepEqual(a.state.lobby.online, [a.user, b.user, c.user])
  c.send('leaveLobby', { key: code })
  assert.equal(d.state.available[0].count, 2)
  assert.equal(d.state.available[0].capacity, 3)
})

test('old sockets and stale table requests cannot affect a new seat', (t) => {
  const { connect } = run(t)
  const old = connect(),
    b = connect()
  const first = old.host(),
    a = old.reconnect()
  assert.ok(old.replaced)
  old.send('leaveLobby')
  old.disconnect()
  assert.equal(a.state.lobby.key, first)
  a.send('leaveLobby', { key: first })
  const code = a.host()
  a.send('leaveLobby', { key: first })
  assert.equal(a.state.lobby.key, code)
  b.send('join', { code: code + '1' })
  assert.equal(b.state.match, null)
  b.send('join', { code })
  const key = b.state.match.key
  b.send('resign', { owner: a.user, key })
  b.send('resign', { key: first })
  assert.equal(a.state.match.over, false)
  b.act('6')
  b.act('1')
  assert.equal(b.state.match.sealed, '6')
  assert.equal(a.state.match.sealed, null)
  b.send('resign', { key })
  assert.equal(a.state.match.over, true)
  a.send('dismiss', { key: first })
  assert.equal(a.state.match.key, key)
})

test('when both players miss a shared deadline, inactivity cannot award a free win', (t) => {
  const { connect, advance, h } = run(t)
  const a = connect(),
    b = connect()
  b.send('join', { code: a.host() })
  advance(90000)
  assert.equal(a.state.match.over, true)
  assert.equal(a.state.match.winner, -1)
  assert.equal(a.state.me.wins, 0)
  assert.equal(b.state.me.wins, 0)
  assert.equal(h.completed.length, 1)
  assert.equal(h.completed[0].header.reason, 'timeout')
  assert.equal(h.completed[0].body.events.filter((e) => e.type === 'timeout').length, 2)
  advance(90000)
  assert.equal(h.completed.length, 1)
})

test('a timely sealed bid remains private after the other guest times out', (t) => {
  const { connect, advance, h } = run(t)
  const a = connect(),
    b = connect()
  b.send('join', { code: a.host() })
  a.act('2')
  advance(90000)
  assert.equal(a.state.match.winner, 0)
  assert.equal(b.state.match.sealed, null)
  assert.equal(b.state.match.reveal, undefined)
  assert.equal(h.completed[0].body.events[0].after, undefined)
})

test('a ready season survives a short reconnect and advances when an unready guest leaves', (t) => {
  const { connect, advance } = run(t)
  const a = connect()
  let b = connect()
  const key = a.host({ config: { count: 3, group: true } })
  b.send('join', { code: key })
  a.send('launch', { key })
  a.send('ready', { key, phase: 'final', day: 1 })
  assert.equal(a.state.season.ready.length, 0)
  a.send('ready', { key, phase: 'main', day: 1 })
  b.disconnect()
  advance(2000)
  assert.equal(a.state.match, null)
  assert.deepEqual(a.state.season.online, [a.user])
  b = b.reconnect()
  advance(15000)
  assert.equal(a.state.match, null)
  b.disconnect()
  advance(15000)
  assert.equal(a.state.match.id, 'crown')
  b = b.reconnect()
  assert.equal(a.state.match.key, b.state.match.key)
  assert.ok(b.state.match.play)
})

test('a preview resends unconfirmed private records across a connection handoff', (t) => {
  const { connect } = run(t, true)
  let a = connect()
  const b = connect()
  b.send('join', { code: a.host() })
  const key = a.state.match.key
  a.act('5')
  b.act('3')
  b.send('resign')
  assert.equal(a.records.length, 1)
  assert.equal(a.records[0].review.events[0].id, '5')
  a.send('dismiss', { key })
  a = a.reconnect()
  assert.equal(a.records.length, 1)
  assert.equal(a.records[0].review.id, key)
  assert.equal(a.records[0].owner, a.user)
  a.send('reviewAck', { owner: a.user, id: key })
  a = a.reconnect()
  assert.equal(a.records.length, 0)
})

test('Unicode nicknames and chat stay round-trippable across JSON and SQL storage', (t) => {
  const { connect } = run(t)
  const a = connect()
  a.send('name', { name: '☼'.repeat(17) + '🌅' })
  assert.ok(a.state.me.name.isWellFormed())
  a.send('chat', { channel: 'House', text: 'Hello\u0000, 🌅\uD800' })
  const text = a.messages.at(-1).text
  assert.equal(text.includes('\u0000'), false)
  assert.ok(text.isWellFormed())
})

test('both human guests can offer, cancel and accept a fresh rematch with reversed seats', (t) => {
  const { connect, h, db } = run(t)
  const a = connect()
  let b = connect()
  b.send('join', { code: a.host() })
  const key = a.state.match.key
  a.act('7')
  b.act('1')
  b.send('resign', { key })
  assert.deepEqual(a.state.match.rematch, { requested: false, offered: false, online: true })
  const offer = (p, request = true) => p.send('rematch', { key, request })
  offer(a)
  offer(a)
  assert.equal(a.state.match.rematch.requested, true)
  assert.equal(b.state.match.rematch.offered, true)
  offer(a, false)
  assert.equal(b.state.match.rematch.offered, false)
  b.disconnect()
  assert.equal(a.state.match.rematch.online, false)
  offer(a)
  assert.equal(a.state.match.rematch.requested, false)
  b = b.reconnect()
  offer(b)
  offer(a)
  assert.notEqual(a.state.match.key, key)
  assert.equal(Object.hasOwn(db.matches, key), false)
  assert.equal(a.state.match.round, 1)
  assert.equal(a.state.match.key, b.state.match.key)
  assert.equal(a.state.match.seat, 1)
  assert.equal(b.state.match.seat, 0)
  assert.deepEqual(a.state.match.score, [0, 0])
  assert.equal(a.state.match.rematch, null)
  assert.equal(h.completed.length, 1)
  assert.equal(h.completed[0].header.id, key)
  assert.deepEqual(h.completed[0].header.score, [3, 0])
  a.send('act', { key, rev: 0, id: '7' })
  assert.equal(a.state.match.play, true)
  b.send('resign', { key: b.state.match.key })
  offer(a)
  assert.equal(b.state.match.rematch.offered, false)
  b.send('dismiss', { key: b.state.match.key })
  assert.equal(a.state.match.rematch, null)
})

test('online readiness advances through a voluntary departure, a disconnected host gets a grace period', (t) => {
  const { connect } = run(t)
  const a = connect(),
    b = connect()
  const key = a.host({ config: { count: 3, group: true } })
  b.send('join', { code: key })
  a.send('launch', { key })
  a.send('ready', { key })
  b.send('end', { key })
  assert.equal(a.state.match.id, 'crown')
  assert.equal(a.state.match.deadline, null)
  assert.equal(b.state.match, null)
  assert.equal(b.state.season, null)
})

test('stale seat and wrong revision packets cannot displace the legal first choice', (t) => {
  const { connect, h } = run(t)
  const a = connect(),
    b = connect()
  b.send('join', { code: a.host() })
  const key = a.state.match.key
  a.send('act', { key, seat: 1, rev: 0, id: '5' })
  assert.equal(a.state.match.sealed, null)
  a.send('act', { key, seat: 0, rev: 0, id: '7' })
  b.send('act', { key, seat: 1, rev: 0, id: '1' })
  a.send('act', { key, seat: 0, rev: 0, id: '6' })
  assert.equal(a.state.match.play, true)
  a.send('resign', { key })
  assert.equal(h.completed[0].header.moves, 2)
})

test('a full batch publishes one fresh presence frame without altering private table order', (t) => {
  const { connect, db, sockets } = run(t)
  const a = connect(),
    b = connect()
  const h = house(db, sockets, null, true)
  let frames = 0
  const receive = b.emit.bind(b)
  b.emit = (event, d) => {
    if (event === 'people') frames++
    receive(event, d)
  }
  for (let z = 7; z > 4; z -= 0.1) h.receive(a, { verb: 'move', x: 0, z, yaw: 0 })
  h.receive(a, { verb: 'create', game: 'crown', mode: 'private' })
  assert.ok(a.state.lobby)
  assert.equal(frames, 0)
  h.publish()
  h.publish()
  assert.equal(frames, 1)
  const me = b.people.find((p) => p.id === a.user)
  assert.ok(me.z < 4.2)
  assert.equal(me.busy, true)
})

test('solo survival waits for its player across a disconnect, shared games keep clocks even vs bots', (t) => {
  const { connect, advance } = run(t)
  let a = connect()
  a.host({ mode: 'practice', config: { count: 3, playlist: ['crown'] } })
  a.send('ready')
  const key = a.state.match.key
  assert.equal(a.state.match.deadline, null)
  a.disconnect()
  advance(95000)
  a = a.reconnect()
  assert.equal(a.state.match.key, key)
  assert.equal(a.state.match.round, 1)
  assert.equal(a.state.match.play, true)
})

test('a late resignation cannot change a turn already lost by the other player on time', (t) => {
  const { connect, h } = run(t)
  const a = connect(),
    b = connect()
  b.send('join', { code: a.host() })
  a.act('1')
  t.mock.timers.tick(90001)
  a.send('resign', { key: a.state.match.key })
  assert.equal(h.completed[0].header.reason, 'timeout')
  assert.equal(a.state.match.winner, 0)
})

function takeSeat(p, game, mode = 'practice', skill, practiceSeat) {
  const t = table(game)
  p.move(t.x, t.z + t.radius + 1.15)
  p.send('create', { game, mode, skill, practiceSeat })
  return p.state.lobby?.key
}

test('Afterimage turns privately, survives a seat handoff and records only seals', (t) => {
  const { connect, h } = run(t)
  let a = connect()
  const b = connect()
  b.send('join', { code: takeSeat(a, 'memory', 'private') })
  const { key, deadline } = a.state.match
  const remembered = []
  for (let rev = 0; rev < 5; rev++) {
    const prior = b.state.match
    const count = b.states.length
    remembered.push(prior.memorize)
    assert.deepEqual(a.state.match.memorize, prior.memorize)
    assert.equal(prior.memorize.length, 6)
    assert.equal(prior.strip, null)
    assert.deepEqual(prior.actions.map((x) => x.id), ['turn'])
    a.act('1')
    a.send('act', { key, rev: rev - 1, id: 'turn' })
    a.send('act', { key, rev, seat: 1, id: 'turn' })
    assert.equal(a.state.match.strip, null)
    assert.equal(a.state.match.play, true)
    a.act('turn')
    const turned = a.state.match
    assert.equal(turned.rev, rev)
    assert.equal(turned.memorize, null)
    assert.equal(turned.strip.length, 3)
    assert.equal(turned.actions.length, 15)
    assert.equal(b.states.length, count)
    a.act('turn')
    if (rev === 0) {
      a = a.reconnect()
      assert.equal(a.state.match.deadline, deadline)
    }
    assert.deepEqual(a.state.match, turned)
    a.act('1')
    a.act('3')
    assert.equal(a.state.match.sealed, '1')
    assert.equal(b.states.length, count)
    assert.deepEqual(b.state.match, prior)
    b.act('turn')
    assert.deepEqual(b.state.match.strip, turned.strip)
    b.act('3')
  }
  assert.ok(a.state.match.over)
  for (const [guest, id] of [[a, '1'], [b, '3']]) {
    const { events } = playerRecord(h.completed[0], guest.user)
    assert.deepEqual(events.map((e) => e.id), Array(5).fill(id))
    assert.deepEqual(events.map((e) => e.before.memorize), remembered)
    assert.ok(events.every((e) => e.before.legal.length === 15))
    assert.equal(guest.state.me.ledger.memory.moves, 5)
  }
})

test('A late Afterimage turn cannot reveal the unplayed flop or reset the clock', (t) => {
  const { connect, h } = run(t)
  const a = connect()
  const b = connect()
  b.send('join', { code: takeSeat(a, 'memory', 'private') })
  a.act('turn')
  a.act('1')
  t.mock.timers.tick(90001)
  b.act('turn')
  assert.equal(h.completed[0].header.reason, 'timeout')
  assert.equal(b.state.match.winner, 0)
  assert.equal(b.state.match.strip, null)
  assert.equal(b.state.match.memorize, null)
  assert.deepEqual(b.state.match.actions, [])
})

test('Afterimage preview recovery keeps the same shared cards and the six positions covered', (t) => {
  const { connect, vault } = run(t, true)
  const a = connect()
  takeSeat(a, 'memory')
  a.act('turn')
  const fresh = house(emptyHouse(), new Map(), vault)
  let match
  const peer = {
    emit(name, state) {
      if (name === 'state') match = state.match
    },
  }
  fresh.connect(peer, { token: a.token, receipt: a.state.receipt })
  assert.equal(match.deadline, null)
  assert.equal(match.memorize, null)
  assert.deepEqual(match.strip, a.state.match.strip)
  fresh.receive(peer, { verb: 'act', key: match.key, rev: match.rev, id: '1' })
  assert.equal(match.sealed, '1')
})

test('practice offers each turn order or named role only when the opening changes', () => {
  for (const g of catalog()) {
    const alternating = !g.solo && !g.coop && start(g.id).turn === 0
    assert.equal(
      !!practiceRoles(g.id),
      alternating || ['veil', 'constellation', 'formula'].includes(g.id),
      g.id,
    )
  }
  assert.deepEqual(practiceRoles('constellation').slice(1), ['Suns', 'Moons'])
  assert.deepEqual(practiceRoles('formula'), ['Build order', 'First', 'Second'])
  assert.deepEqual(practiceRoles('goats').slice(1), ['Goats', 'Tigers'])
  assert.deepEqual(practiceRoles('claim').slice(1), ['Witness', 'Challenger'])
  assert.deepEqual(practiceRoles('veil').slice(1), ['Keeper', 'Spy'])
  assert.deepEqual(practiceRoles('fence').slice(1), ['First', 'Second'])
})

test('a guest on Moons finishes the partner’s chart and reviews each moon step', (t) => {
  const { connect, advance, h } = run(t)
  const chart = starDeals.findIndex((row) => row.join() === '2,10,0,18')
  assert(chart >= 0)
  t.mock.method(Math, 'random', () => (chart + 0.5) / starDeals.length)
  let a = connect()
  a.send('training', { enabled: true })
  for (const win of [true, false]) {
    takeSeat(a, 'constellation', 'practice', 'expert', 1)
    const { key, seat, skill, play, partnerId } = a.state.match
    assert.deepEqual([seat, skill, play], [1, undefined, false])
    assert.match(a.state.match.hint, /^Suns/)
    for (let i = 0; i < 12; i++) advance(1000)
    assert.equal(a.state.match.play, true)
    assert.match(a.state.match.hint, /^Moons/)
    assert.deepEqual(a.state.match.score, [12, 0])
    a.act('1')
    a.disconnect()
    a = a.reconnect()
    assert.equal(a.state.match.key, key)
    assert.equal(a.state.match.seat, 1)
    assert.equal(a.state.match.partnerId, partnerId)
    for (const k of win ? [6, 7, 8, 13, 18] : [6, 5]) a.act(String(k))
    const count = win ? 6 : 3
    const row = h.completed.at(-1)
    const review = playerRecord(row, a.user)
    assert.equal(review.winner, win ? 0 : 1)
    assert.deepEqual(review.score, [12, count])
    assert.equal(review.events.length, count)
    assert(review.events.every((e) => e.seat === 1 && e.source === 'human'))
    const training = [...decisions(row)]
    assert.equal(training.length, 12 + count)
    assert(training.every((d) => d.delta === 1 && d.result === (win ? 'win' : 'loss')))
    const result = a.state.me.ledger.constellation
    assert.equal(result.best, undefined, 'Neither partner’s path length is a high score')
    assert.deepEqual([result.clean, result.wins, result.losses, result.skill], [1, 1, +!win, undefined])
    assert.equal(a.state.me.history[partnerId].wins, 1)
    a.send('dismiss')
  }
  takeSeat(a, 'constellation')
  assert.equal(a.state.match.seat, 0)
  assert.equal(a.state.match.play, true)
})

test('a guest can answer a resident opening, keep the seat on reconnect and return to first', (t) => {
  const { connect, db, advance, h } = run(t)
  // Fix a deal on which the opening search misses. Only this fixture knows the target.
  t.mock.method(Math, 'random', () => 0.17)
  let a = connect()
  a.move(-4, 2)
  a.send('partner', { to: 'bot0' })
  takeSeat(a, 'hunt', 'practice', 'expert', 1)
  const { key, partnerId, seat, names, play, deadline } = a.state.match
  const m = db.matches[key]
  const target = String(m.s.target)
  assert.deepEqual([partnerId, seat, names[0], play, deadline], ['bot0', 1, 'Mara', false, null])
  assert.deepEqual(m.ids, ['bot0', a.user])
  a.act(target)
  assert.equal(m.record.events.length, 0)
  advance(1000)
  assert.equal(m.record.events[0].source, 'bot')
  a.disconnect()
  a = a.reconnect()
  assert.equal(a.state.match.seat, 1)
  assert.equal(a.state.match.skill, 'expert')
  assert.equal(a.state.match.play, true)
  const rev = a.state.match.rev
  a.send('act', { key, seat: 0, rev, id: target })
  assert.equal(a.state.match.rev, rev)
  a.send('act', { key, seat: 1, rev, id: target })
  a.send('act', { key, seat: 1, rev, id: target })
  assert.equal(a.state.match.winner, 1)
  assert.equal(a.state.me.ledger.hunt.clean, 1)
  assert.equal(a.state.me.ledger.hunt.skill, 'expert')
  assert.equal(a.state.me.ledger.hunt.best, a.state.match.score[1])
  assert.deepEqual(a.state.me.history.bot0, { played: 1, wins: 1, last: 'hunt' })
  assert.equal(h.completed.length, 1)
  const row = h.completed[0]
  assert.deepEqual(row.owners, [null, a.user])
  const review = playerRecord(row, a.user)
  assert.deepEqual(review.seats, ['bot', 'human'])
  assert.deepEqual([review.seat, review.winner, review.skill], [1, 1, 'expert'])
  assert.deepEqual(
    review.events.map((e) => [e.seat, e.source, e.id]),
    [[1, 'human', target]],
  )
  assert.deepEqual(
    Array.from(decisions(row), (e) => [e.seat, e.source]),
    [[0, 'bot']],
  )
  a.send('dismiss', { key })
  takeSeat(a, 'hunt')
  assert.equal(a.state.match.seat, 0)
  assert.equal(a.state.match.partnerId, 'bot0')
  assert.equal(a.state.match.names[1], 'Mara')
  a.send('resign')
  assert.deepEqual(a.state.me.history.bot0, { played: 2, wins: 1, last: 'hunt' })
})

test('Rolling Die reconnects between seals and restores both public bearings through the finish', (t) => {
  const { connect, advance, h, db } = run(t)
  t.mock.method(Math, 'random', () => 0.51)
  let a = connect()
  takeSeat(a, 'cube', 'practice', 'expert')
  const { key, turn, course } = a.state.match
  assert.equal(turn, -1)
  a.act('1')
  a.disconnect()
  a = a.reconnect()
  assert.equal(a.state.match.sealedLabel, 'Right')
  assert.deepEqual(a.state.match.course, course)
  assert.equal(a.state.match.play, false)
  advance(1000)
  assert.equal(a.state.match.round, 2)
  let steps = 0
  while (!a.state.match.over) {
    assert(++steps <= 25)
    const m = a.state.match
    if (!m.play) {
      advance(1000)
      continue
    }
    const before = structuredClone(m.course)
    advance(1000)
    assert.ok(db.matches[key].s.pending[1])
    assert.equal(a.state.match.sealed, undefined)
    assert.equal(a.state.match.rev, m.rev)
    assert.deepEqual(a.state.match.course, before)
    a.act(m.actions.at(-1).id)
  }
  const review = playerRecord(h.completed[0], a.user)
  assert.equal(review.events.length, 8)
  assert.ok(review.events.every((e, j) => e.seat === 0 && e.after.ruling.round === j + 1))
  assert.deepEqual(review.events[0].before.course, course)
  assert.deepEqual(review.events.at(-1).after.ruling.at, [24, 24])
})

test('Claim together then build second in all three rounds of Golden Mean', (t) => {
  const { connect, db, advance, h } = run(t)
  t.mock.method(Math, 'random', () => 0.51)
  let a = connect()
  takeSeat(a, 'formula', 'practice', 'expert', 1)
  const { key, seat, turn, play } = a.state.match
  assert.deepEqual([seat, turn, play], [1, -1, true])
  const first = a.state.match.actions[0].id
  a.act(first)
  a.disconnect()
  a = a.reconnect()
  assert.equal(a.state.match.sealed, first)
  assert.equal(a.state.match.play, false)
  let steps = 0
  while (!a.state.match.over) {
    assert(++steps <= 80)
    const m = a.state.match
    if (!m.play) {
      if (m.turn === 0) assert.doesNotMatch(m.hint, /[+−×]/)
      advance(1000)
      continue
    }
    if (m.turn === -1) {
      const previous = structuredClone(m.actions)
      advance(1000)
      assert.equal(a.state.match.rev, m.rev)
      assert.equal(a.state.match.sealed, undefined)
      assert.deepEqual(a.state.match.actions, previous)
      assert.ok(db.matches[key].s.pending[0])
    }
    a.act((m.actions.find((a) => a.id === 'bank') || m.actions[0]).id)
  }
  const review = playerRecord(h.completed[0], a.user)
  assert.equal(review.seat, 1)
  assert.ok(review.events.every((e) => e.seat === 1))
  assert.deepEqual(
    review.events.filter((e) => e.before.turn === -1).map((e) => e.round),
    [1, 2, 3],
  )
})

test('the Spy sees the public bot claim, never the true seal, even across a cold save', (t) => {
  const { connect, db, vault, advance } = run(t, true)
  const a = connect()
  takeSeat(a, 'veil', 'practice', 'relaxed', 1)
  const { key, seat, hint, prompt, partnerId } = a.state.match
  assert.ok(partnerId.startsWith('bot'))
  assert.equal(seat, 1)
  assert.match(hint, /^Spy/)
  assert.doesNotMatch(hint, /True seal/)
  assert.match(prompt, /^Keeper claims/)
  assert.deepEqual(db.matches[key].s.botSeats, [true, false])
  const next = emptyHouse()
  const owner = vault.recover(next, a.token, a.state.receipt)
  assert.deepEqual(next.matches[owner.match].ids, [partnerId, owner.id])
  assert.deepEqual(next.matches[owner.match].s.botSeats, [true, false])
  a.act('0')
  advance(1000)
  assert.equal(a.state.match.round, 2)
  assert.match(a.state.match.hint, /^Keeper.*True seal/)
  assert.equal(a.state.match.prompt, undefined)
  a.send('resign')
  const review = a.records.at(-1).review
  assert.equal(review.seat, 1)
  assert.equal(review.events[0].before.prompt, prompt)
  assert.ok(review.events.every((e) => e.seat === 1))
})

test('the same resident still remembers a betrayal after a change of sides', (t) => {
  const { connect, db, advance } = run(t)
  const a = connect()
  a.move(-4, 2)
  a.send('partner', { to: 'bot0' })
  takeSeat(a, 'pact')
  a.act('1')
  advance(1000)
  a.send('resign')
  a.send('dismiss')
  takeSeat(a, 'goats', 'practice', 'house', 1)
  advance(1000)
  assert.equal(a.state.match.play, true)
  assert.match(a.state.match.hint, /Tigers/)
  a.send('resign')
  a.send('dismiss')
  takeSeat(a, 'pact')
  assert.deepEqual(db.matches[a.state.match.key].s.history, [1, 0])
  assert.equal(a.state.me.history.bot0.played, 2)
})

test('only an explicit practice selection changes sides, never an invitation or sealed duel', (t) => {
  const { connect, db } = run(t)
  const a = connect(),
    b = connect()
  for (const [id, seat] of [
    ['goats', '1'],
    ['goats', true],
    ['goats', 2],
    ['goats', 0],
    ['crown', 1],
    ['pact', 1],
    ['lock', 1],
    ['relay', 1],
  ]) {
    takeSeat(a, id, 'practice', 'relaxed', seat)
    assert.equal(a.state.match.seat, 0, id)
    a.send('resign')
    a.send('dismiss')
  }
  takeSeat(a, 'goats', 'practice', 'expert', 1)
  assert.match(a.state.match.hint, /Tigers/)
  assert.equal(a.state.match.play, false)
  a.send('resign')
  a.send('dismiss')
  const code = takeSeat(a, 'goats', 'private', 'expert', 1)
  b.send('join', { code })
  assert.deepEqual(db.matches[a.state.match.key].ids, [a.user, b.user])
  assert.match(a.state.match.hint, /Goats/)
  assert.equal(a.state.match.partnerId, null)
  assert.equal(a.state.match.skill, undefined)
})

test('ledger counts each completed table once and never publishes personal progress', (t) => {
  const { connect, advance } = run(t)
  let a = connect()
  const b = connect(),
    spectator = connect()
  assert.deepEqual(a.state.me.ledger, {})
  b.send('join', { code: a.host() })
  const lots = a.state.match.strip
  const one = lots.findIndex((e) => e.text.endsWith('1'))
  assert.ok(one > 0)
  const common = ['2', '3', '4', '5', '6']
  for (let i = 0; i < 7; i++) {
    const rank = common[0]
    a.act(i === 0 ? '7' : i === one ? '1' : rank)
    b.act(i === 0 ? '1' : i === one ? '7' : rank)
    if (i !== 0 && i !== one) common.shift()
  }
  assert.deepEqual(a.state.me.ledger.crown, {
    wins: 1,
    losses: 0,
    draws: 0,
    finished: 1,
    clean: 1,
    best: 3,
    moves: 7,
    last: Date.now(),
  })
  assert.deepEqual(b.state.me.ledger.crown, {
    wins: 0,
    losses: 1,
    draws: 0,
    finished: 1,
    clean: 0,
    best: 1,
    moves: 7,
    last: Date.now(),
  })
  assert.deepEqual(spectator.state.me.ledger, {})
  assert.ok(spectator.people.every((p) => !p.ledger))
  const original = a.state.me.ledger
  a = a.reconnect()
  advance(100000)
  assert.deepEqual(a.state.me.ledger, original)
  const key = a.state.match.key
  a.send('rematch', { key, request: true })
  b.send('rematch', { key, request: true })
  for (let i = 1; i <= 7; i++) {
    a.act(String(i))
    b.act(String(i))
  }
  assert.deepEqual(a.state.me.ledger.crown, {
    wins: 1,
    losses: 0,
    draws: 1,
    finished: 2,
    clean: 1,
    best: 3,
    moves: 14,
    last: Date.now(),
  })
  a.send('dismiss')
  b.send('dismiss')
  b.send('join', { code: a.host() })
  b.act('3')
  a.send('resign')
  assert.equal(a.state.me.ledger.crown.losses, 1)
  assert.equal(b.state.me.ledger.crown.wins, 1)
  assert.equal(a.state.me.ledger.crown.finished, 2)
  assert.equal(b.state.me.ledger.crown.finished, 2)
  assert.equal(b.state.me.ledger.crown.clean, 0)
})

test('practice awards strongest beaten skill only for manual wins, including after cold receipt restore', (t) => {
  const { connect, db } = run(t, true)
  const a = connect()
  for (const [skill, earned] of [
    ['relaxed', 'relaxed'],
    ['expert', 'expert'],
    ['house', 'expert'],
  ]) {
    takeSeat(a, 'hunt', 'practice', skill)
    // The fixture can see the secret so it can play a deterministic first-turn win.
    a.act(String(db.matches[a.state.match.key].s.target))
    assert.equal(a.state.match.winner, 0)
    assert.equal(a.state.me.ledger.hunt.skill, earned)
    a.send('dismiss')
  }
  takeSeat(a, 'hunt', 'practice', 'expert')
  a.send('resign')
  const earned = a.state.me.ledger.hunt
  assert.equal(earned.wins, 3)
  assert.equal(earned.losses, 1)
  assert.equal(earned.clean, 3)
  assert.equal(earned.moves, 3)
  assert.equal(earned.finished, 3)
  assert.equal(earned.skill, 'expert')
  // Simulate receipt-only recovery in a fresh process with the same build key.
  const profile = db.users[a.user]
  const key = randomBytes(32).toString('hex'),
    v = receipts(key)
  const next = emptyHouse()
  const restored = v.recover(next, a.token, v.seal(db, profile))
  assert.deepEqual(restored.ledger.hunt, earned)
})

test('full 61-entry ledger fits preview receipts and checkpointed moves count after restoration', (t) => {
  const { connect, db } = run(t, true)
  const a = connect()
  const p = db.users[a.user]
  p.ledger = Object.fromEntries(
    catalog().map((g, i) => [
      g.id,
      {
        wins: i,
        losses: 2 * i,
        draws: i + 1,
        finished: 10 * i,
        clean: i,
        best: i + 10,
        moves: 181 * i,
        last: Date.now() + i * 17333,
        skill: 'expert',
      },
    ]),
  )
  assert.equal(Object.keys(p.ledger).length, 61)
  delete p.ledger.seven
  takeSeat(a, 'seven')
  for (let n = 0; n < 68; n++) a.act('0')
  assert.ok(a.state.receipt.length < 60000)
  const part = a.records.at(-1).review
  assert.equal(part.events.length, 64)
  const back = a.reconnect()
  assert.equal(back.records[0].review.id, part.id)
  back.send('reviewAck', { id: part.id })
  back.send('resign')
  assert.deepEqual(back.state.me.ledger.seven, {
    wins: 0,
    losses: 1,
    draws: 0,
    finished: 0,
    clean: 0,
    best: 0,
    moves: 68,
    last: Date.now(),
  })
  assert.equal(Object.keys(back.state.me.ledger).length, 61)
  assert.ok(back.state.receipt.length < 60000)
})

test('cooperative results credit both guests for a solve and neither guest for a concession', (t) => {
  const { connect, db } = run(t)
  const a = connect(),
    b = connect()
  b.send('join', { code: takeSeat(a, 'relay', 'private') })
  let play = db.matches[a.state.match.key].s
  const solution = play.solution.slice()
  for (const j of solution) [a, b][play.turn].act(String(j))
  assert.ok(a.state.match.over)
  for (const p of [a, b]) {
    assert.equal(p.state.me.ledger.relay.wins, 1)
    assert.equal(p.state.me.ledger.relay.clean, 1)
    p.send('dismiss')
  }
  b.send('join', { code: takeSeat(a, 'relay', 'private') })
  b.send('resign')
  for (const p of [a, b]) {
    assert.equal(p.state.me.ledger.relay.wins, 1)
    assert.equal(p.state.me.ledger.relay.losses, 1)
    assert.equal(p.state.me.ledger.relay.finished, 1)
    assert.equal(p.state.me.ledger.relay.skill, undefined)
  }
})

test('season automatic choices stay in review without advancing personal manual milestones', (t) => {
  const { connect, advance, h } = run(t)
  const a = connect()
  a.host({ mode: 'practice', config: { count: 3, group: true } })
  a.send('ready')
  a.send('autoplay')
  for (let i = 0; i < 10 && !a.state.match.over; i++) advance(1200)
  assert.ok(a.state.match.over)
  assert.equal(a.state.me.ledger.crown.finished, 0)
  assert.equal(a.state.me.ledger.crown.moves, 0)
  assert.equal(a.state.me.ledger.crown.clean, 0)
  assert.equal(h.completed[0].body.events.filter((e) => e.source === 'auto').length, 7)
})

test('AI statements are permitted only for actual bot seats, including after replacement', (t) => {
  const { connect, db } = run(t)
  const a = connect(),
    b = connect()
  takeSeat(a, 'veil')
  assert.deepEqual(db.matches[a.state.match.key].s.botSeats, [false, true])
  a.send('resign')
  a.send('dismiss')
  b.send('join', { code: takeSeat(a, 'veil', 'private') })
  const m = db.matches[a.state.match.key]
  assert.deepEqual(m.s.botSeats, [false, false])
  delete m.s.botSeats
  a.reconnect()
  assert.deepEqual(m.s.botSeats, [false, false])
})

test('private replies in Oracle stay with the asking seat through review and training', (t) => {
  const { db, h, connect } = run(t)
  const a = connect(),
    b = connect()
  a.send('training', { enabled: true })
  b.send('join', { code: takeSeat(a, 'oracle', 'private') })
  db.matches[a.state.match.key].s.secret = [18, 4]
  a.act('q0')
  b.act('q1')
  a.act('q3')
  b.act('q2')
  a.act('4')
  const row = h.completed[0]
  const self = playerRecord(row, a.user),
    other = playerRecord(row, b.user)
  assert.match(self.events[0].after.note, /At most 12\?\s+Yes/)
  assert.equal(self.events[0].before.log, undefined)
  assert.deepEqual(self.events[1].before.log, [self.events[0].after.note])
  assert.match(self.events[1].after.note, /Prime\?\s+No/)
  assert.deepEqual(self.events[2].before.log, [self.events[1].after.note, self.events[0].after.note])
  assert.equal(self.events[2].after.note, undefined)
  assert.match(other.events[0].after.note, /Even\?\s+Yes/)
  assert.match(other.events[1].after.note, /Multiple of 3\?\s+Yes/)
  const samples = [...decisions(row)]
  assert.deepEqual(
    samples.map((s) => s.observation.log),
    self.events.map((e) => e.before.log),
  )
  assert.doesNotMatch(JSON.stringify([samples, self]), /Even\?\s+Yes|Multiple of 3\?\s+Yes/)
  assert.doesNotMatch(JSON.stringify(other), /At most 12\?\s+Yes|Prime\?\s+No/)
})

test('repeated codebreaking clues survive a full six-entry log without misreading digits as names', (t) => {
  const { connect, db, h } = run(t)
  const a = connect()
  a.send('name', { name: '1' })
  takeSeat(a, 'lock')
  db.matches[a.state.match.key].s.secret = [6, 6, 6]
  for (let n = 0; n < 24; n++) a.act('1')
  const events = h.completed[0].body.events
  const clues = events.filter((e) => e.after.note).map((e) => e.after.note)
  assert.equal(clues.length, 8)
  assert.ok(clues.every((c) => c.startsWith('1 1 1')))
  assert.deepEqual(events.at(-1).before.log, clues.slice(0, 6))
  assert.equal(events[0].before.log, undefined)
})

test('preview restores only the owner review after dismissal and expiry of process memory', (t) => {
  const { connect, vault } = run(t, true)
  const first = connect(),
    rival = connect()
  rival.send('join', { code: first.host() })
  const key = first.state.match.key
  first.act('5')
  rival.act('3')
  rival.send('resign')
  first.send('dismiss', { key })
  const saved = []
  const fresh = emptyHouse()
  const add = (owner, r) => saved.push({ owner, r })
  assert.equal(vault.recover(fresh, rival.token, first.state.receipt, add), undefined)
  assert.equal(saved.length, 0)
  const restored = vault.recover(fresh, first.token, first.state.receipt, add)
  assert.equal(restored.match, null)
  assert.deepEqual(fresh.matches, {})
  assert.equal(saved[0].owner, first.user)
  assert.equal(saved[0].r.id, key)
  assert.deepEqual(
    saved[0].r.events.map((e) => e.id),
    ['5'],
  )
  first.send('reviewAck', { owner: rival.user, id: key })
  vault.recover(emptyHouse(), first.token, first.state.receipt, add)
  assert.equal(saved.length, 2)
  first.send('reviewAck', { owner: first.user, id: key })
  vault.recover(emptyHouse(), first.token, first.state.receipt, add)
  assert.equal(saved.length, 2)
})

test('an oversized unconfirmed review can never displace the live preview save', (t) => {
  const { connect, db, vault } = run(t, true)
  const a = connect()
  a.host({ mode: 'practice' })
  const profile = db.users[a.user]
  for (const large of [randomBytes(50000).toString('hex'), 'x'.repeat(1050000)]) {
    const pending = new Map([
      ['large', { id: 'large', events: [{ label: large }] }],
      ['last', { id: 'last', events: [] }],
    ])
    const blob = vault.seal(db, profile, pending)
    assert.ok(blob.length < 60000)
    const got = []
    const user = vault.recover(emptyHouse(), a.token, blob, (_, r) => got.push(r.id))
    assert.equal(user.match, a.state.match.key)
    assert.deepEqual(got, ['last'])
  }
})

test('long puzzle checkpoints stay ordered in the last encrypted receipt when IndexedDB refuses writes', (t) => {
  const { connect, vault } = run(t, true)
  const a = connect()
  takeSeat(a, 'seven')
  for (let n = 0; n < 130; n++) a.act('0')
  a.send('resign')
  a.send('dismiss')
  const saved = []
  const user = vault.recover(emptyHouse(), a.token, a.state.receipt, (_, r) => saved.push(r))
  assert.equal(user.ledger.seven.moves, 130)
  assert.deepEqual(
    saved[2].parts,
    saved.slice(0, 2).map((r) => r.id),
  )
  const moves = saved.flatMap((r) => r.events).filter((e) => e.type === 'move')
  assert.deepEqual(
    moves.map((e) => e.seq),
    Array.from({ length: 130 }, (_, n) => n + 1),
  )
})

function tournament(t, settings = {}) {
  const base = run(t)
  const players = [base.connect(), base.connect(), base.connect()]
  const key = players[0].host({
    config: { count: 3, group: true, exile: false, duel: 'crown', final: 'crown', ...settings },
  })
  for (const p of players.slice(1)) p.send('join', { code: key })
  players[0].send('launch', { key })
  return { ...base, players, key, season: base.db.seasons[key] }
}

test('duel spectators keep their own result, see only resolved scores and cannot block the final', (t) => {
  const { players, key, advance } = tournament(t)
  assert.deepEqual(new Set(players[0].state.season.waiting), new Set(players.map((p) => p.user)))
  for (const p of players) p.send('ready', { key, phase: 'main', day: 1 })
  for (let rank = 1; rank <= 7; rank++) for (const p of players) p.act(String(rank))
  const bottom = players[0].state.season.bottom
  const [first, second] = bottom.map((id) => players.find((p) => p.user === id))
  const viewer = players.find((p) => !bottom.includes(p.user))
  const closed = viewer.state.match.key
  assert.ok(viewer.state.match.over)
  assert.deepEqual(new Set(viewer.state.season.waiting), new Set(bottom))
  for (const p of [first, second]) {
    p.send('dismiss')
    p.send('ready', { key, phase: 'duel', day: 1 })
  }
  assert.equal(first.state.match.round, 1)
  assert.equal(viewer.state.match.key, closed)
  viewer.send('dismiss')
  assert.equal(viewer.state.match, null)
  const [table] = viewer.state.season.tables
  assert.equal(viewer.state.season.matches, undefined)
  assert.deepEqual(table, {
    game: 'crown',
    round: 1,
    names: first.state.match.names,
    score: [0, 0],
    deadline: Date.now() + 90000,
    over: false,
  })
  const count = viewer.states.length
  advance(1000)
  first.act('7')
  assert.equal(viewer.states.length, count)
  viewer.send('act', { key: first.state.match.key, id: '5', rev: 0 })
  assert.equal(second.state.match.play, true)
  second.act('1')
  assert.deepEqual(viewer.state.season.tables, [
    { ...table, round: 2, score: [3, 0], deadline: Date.now() + 90000 },
  ])
  second.send('resign')
  assert.equal(viewer.state.season.phase, 'final')
  assert.deepEqual(viewer.state.season.tables, [])
  assert.deepEqual(new Set(viewer.state.season.waiting), new Set([first.user, viewer.user]))
  first.send('dismiss')
  first.send('ready')
  viewer.send('ready')
  assert.equal(viewer.state.match.id, 'crown')
  assert.equal(second.state.match.over, true)
  second.send('dismiss')
  assert.equal(second.state.match, null)
  assert.equal(second.state.season.tables.length, 1)
})

test('a reconnecting viewer gets a full grace period when becoming a finalist', (t) => {
  const { players, season, key, advance } = tournament(t)
  const [a, b, c] = players
  season.phase = 'duel'
  season.bottom = [a.user, b.user]
  a.send('ready')
  b.send('ready')
  c.disconnect()
  b.send('resign')
  a.send('dismiss')
  a.send('ready')
  advance(1000)
  assert.equal(a.state.match, null)
  assert.deepEqual(a.state.season.waiting, [c.user])
  const back = c.reconnect()
  advance(14000)
  assert.equal(a.state.match, null)
  back.send('ready', { key, phase: 'final', day: 2 })
  assert.equal(a.state.match.id, 'crown')
  assert.equal(back.state.match.key, a.state.match.key)
})

test('a timed exile trial keeps the timeline private and awards one result when the player goes missing', (t) => {
  const { players, season, advance, h } = tournament(t, { exile: true })
  const [a, b, c] = players
  season.phase = 'exile'
  season.out = a.user
  b.send('ready')
  assert.deepEqual(b.state.season.waiting, [a.user])
  assert.equal(a.state.match, null)
  a.send('ready')
  assert.equal(a.state.match.id, 'magic')
  assert.equal(a.state.match.deadline, Date.now() + 90000)
  assert.deepEqual(b.state.season.tables, c.state.season.tables)
  const count = b.states.length
  advance(1000)
  assert.equal(b.states.length, count)
  a.disconnect()
  advance(89000)
  assert.equal(b.state.season.phase, 'final')
  assert.deepEqual(b.state.season.tables, [])
  assert.equal(h.completed.length, 1)
  assert.equal(h.completed[0].header.reason, 'timeout')
  assert.equal(h.completed[0].header.winner, 1)
  const back = a.reconnect()
  assert.equal(back.state.me.ledger.magic.losses, 1)
  assert.equal(back.state.me.ledger.magic.finished, 0)
  assert.equal(back.state.match, null)
  b.send('ready')
  c.send('ready')
  assert.equal(back.state.season.tables.length, 1)
  assert.equal(back.state.match, null)
})

test('bot-only stages wait for one viewer to advance, then return to the next active guests', (t) => {
  const { players, season, key, advance } = tournament(t, { count: 5 })
  season.phase = 'duel'
  season.bottom = ['bot0', 'bot1']
  const a = players[0].reconnect(),
    b = players[1]
  advance(5000)
  assert.equal(a.state.season.phase, 'duel')
  assert.equal(a.state.season.waiting.length, 0)
  b.send('ready', { key, day: 1, phase: 'duel' })
  assert.equal(b.state.season.phase, 'main')
  assert.equal(b.state.season.day, 2)
  assert.equal(b.state.season.waiting.length, 3)
})

test('a disconnected spectator keeps their grace through a very short preceding stage', (t) => {
  const { players, season, advance } = tournament(t)
  const [a, b, c] = players
  season.phase = 'duel'
  season.bottom = [a.user, b.user]
  c.disconnect()
  a.send('ready')
  b.send('ready')
  b.send('resign')
  a.send('dismiss')
  a.send('ready')
  advance(11000)
  assert.deepEqual(a.state.season.waiting, [c.user])
  assert.equal(a.state.match, null)
  advance(1001)
  assert.equal(a.state.season.phase, 'final')
  assert.equal(a.state.match.round, 1)
  assert.equal(c.reconnect().state.match.key, a.state.match.key)
})

test('one delayed group tick distinguishes regular bots, autoplay and guests who ran out of time', (t) => {
  const { players, advance, db } = tournament(t, { count: 4 })
  for (const p of players) p.send('ready')
  const [a, b] = players
  a.act('7')
  b.send('autoplay')
  advance(90000)
  const m = db.matches[a.state.match.key]
  assert.equal(a.state.match.round, 2)
  assert.equal(a.state.match.deadline, Date.now() + 90000)
  const moves = m.record.events.filter((e) => e.type === 'move')
  assert.deepEqual(moves.map((e) => e.source).sort(), ['auto', 'bot', 'human', 'timeout'])
  assert.ok(moves.every((e) => e.rev === 0))
  assert.equal(moves.find((e) => e.source === 'human').id, '7')
})

test('a busy private table updates invitations and presence without interrupting strangers', (t) => {
  const { connect, advance } = run(t)
  const outsider = connect()
  const host = connect(), rival = connect(), late = connect(), other = connect()
  const code = host.host()
  const alternate = other.host()
  host.send('invite', { to: rival.user, key: code })
  advance(2000)
  host.send('invite', { to: late.user, key: code })
  other.send('invite', { to: rival.user, key: alternate })
  assert.equal(rival.state.invitations.length, 2)
  assert.equal(late.state.invitations.length, 1)
  rival.send('join', { invited: true, code })
  assert.equal(other.state.lobby.sent.length, 0)
  assert.equal(late.state.invitations.length, 0)
  assert.equal(outsider.people.filter((p) => p.playing).length, 2)
  host.send('resign', { key: host.state.match.key })
  assert.equal(rival.state.match.over, true)
  rival.disconnect()
  assert.equal(host.state.match.rematch.online, false)
  const returned = rival.reconnect()
  assert.equal(host.state.match.rematch.online, true)
  assert.equal(returned.state.match.key, host.state.match.key)
  returned.send('dismiss', { key: returned.state.match.key })
  assert.equal(host.state.match.rematch, null)
  assert.equal(outsider.people.filter((p) => p.playing).length, 1)
  assert.equal(outsider.states.length, 1)
  const publiclyVisible = late.host({ mode: 'open' })
  assert.deepEqual(outsider.state.available.map((l) => l.key), [publiclyVisible])
  late.send('leaveLobby', { key: publiclyVisible })
  assert.deepEqual(outsider.state.available, [])
})

test('expiry at reconnect still publishes the guest and settled result to the house', (t) => {
  const { connect, db } = run(t)
  const host = connect(), rival = connect(), visitor = connect()
  rival.send('join', { code: host.host() })
  const key = rival.state.match.key
  rival.disconnect()
  db.matches[key].deadline = Date.now()
  const fresh = rival.reconnect()
  assert.equal(fresh.state.match.over, true)
  assert.equal(host.state.match.over, true)
  assert.ok(visitor.people.some((person) => person.id === fresh.user && person.playing))
  assert.equal(visitor.states.length, 1)
})

test('Seat portraits follow wardrobe colours and keep human seat order across a reconnect', (t) => {
  const { connect } = run(t)
  const a = connect(), b = connect(), c = connect()
  a.send('wardrobe', { id: 7 })
  b.send('wardrobe', { id: 0 })
  b.send('join', { code: a.host() })
  assert.deepEqual(a.state.match.portraits, [7, 0])
  assert.deepEqual(b.state.match.portraits, [7, 0])
  assert.equal(c.state.match, null)
  b.disconnect()
  assert.deepEqual(b.reconnect().state.match.portraits, [7, 0])
  c.host({ mode: 'practice' })
  assert.equal(c.state.match.portraits, undefined)
})

test('Season portraits leave bot slots empty and work with duplicate styles', (t) => {
  const { players, key } = tournament(t, { count: 5 })
  for (const p of players) p.send('wardrobe', { id: 2 })
  for (const p of players) p.send('ready', { key, phase: 'main', day: 1 })
  for (const p of players) {
    const match = p.state.match
    assert.equal(match.portraits.length, 5)
    assert.equal(match.portraits[match.seat], 2)
    assert.equal(match.portraits.filter((v) => v === 2).length, 3)
    assert.equal(match.portraits.filter((v) => v === null).length, 2)
  }
})
