import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { emptyHouse, house } from '../server/network.js'
import { placeById, places, seatsAt, gestures, refreshments } from '../public/life.js'
import { route, table, traversable } from '../public/plan.js'
import { servers, until } from './continuity-fixture.js'

function room(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 12) })
  const db = emptyHouse(),
    sockets = new Map()
  const h = house(db, sockets)
  function connect(token) {
    const p = {
      notices: [],
      frames: 0,
      emit(type, data) {
        if (type === 'welcome') this.token = data.token
        if (type === 'state') this.state = structuredClone(data)
        if (type === 'notice') this.notices.push(data)
        if (type === 'people') {
          this.people = structuredClone(data)
          this.frames++
        }
      },
      send(verb, opts = {}) {
        h.receive(this, { verb, owner: this.user, ...opts })
      },
      move(x, z, yaw = 0) {
        this.send('move', { x, z, yaw })
      },
      sit(id) {
        this.send('sit', { id })
      },
      gesture(id) {
        this.send('gesture', { id })
      },
      disconnect() {
        h.disconnect(this)
      },
      rejoin() {
        return connect(this.token)
      },
      visible(other) {
        return this.people.find((p) => p.id === other.user)
      },
    }
    h.connect(p, { token })
    return p
  }
  return {
    db,
    h,
    connect,
    advance(ms) {
      t.mock.timers.tick(ms)
      h.tick()
    },
  }
}

test('two guests see the same exclusive seat and losing a claim retains the previous seat', (t) => {
  const { connect, advance } = room(t)
  const a = connect(),
    b = connect()
  a.move(0, 4)
  b.move(0, 4)
  a.sit('crown-1')
  b.sit('crown-6')
  assert.equal(a.state.me.rest, 'crown-1')
  assert.equal(a.visible(b).rest, 'crown-6')
  assert.equal(a.state.me.x, 0)
  assert.equal(a.state.me.z, 4)
  advance(500)
  a.sit('crown-6')
  assert.equal(a.state.me.rest, 'crown-1')
  assert.match(a.notices.at(-1), /Someone else/)
  b.send('rise')
  a.sit('crown-6')
  assert.equal(a.state.me.rest, 'crown-6')
  assert.equal(b.visible(a).rest, 'crown-6')
  assert.equal(b.state.me.rest, null)
  a.send('rise')
  assert.equal(a.state.me.rest, null)
  a.sit('crown-1')
  assert.equal(a.state.me.rest, null)
  advance(500)
  a.sit('crown-1')
  assert.equal(a.state.me.rest, 'crown-1')
})

test('camera turns, tiny steps and a rejected move preserve the seat until 30 cm from its standing origin', (t) => {
  const { connect } = room(t),
    a = connect(),
    b = connect()
  a.move(0, 4)
  a.sit('crown-1')
  a.move(0, 4, 1.8)
  a.move(0, 0)
  a.move(0, 4.15)
  a.move(0, 4.3)
  assert.equal(b.visible(a).rest, 'crown-1')
  a.move(0, 4.31)
  assert.equal(a.state.me.rest, null)
  assert.equal(a.state.me.z, 4.31)
  assert.equal(b.visible(a).rest, null)
})

test('automatic arrivals face an occupied chair and stay at the same table until it fills', (t) => {
  const { connect } = room(t)
  const guests = Array.from({ length: 7 }, () => connect())
  const [host, guest] = guests
  host.move(0, 4)
  host.send('create', { game: 'crown', mode: 'private', config: { count: 8 } })
  const code = host.state.lobby.key
  for (const c of guests.slice(1)) {
    c.move(48, 0)
    c.send('join', { code })
  }
  const claim = { id: 'crown-1', auto: true }
  host.send('sit', claim)
  guest.send('sit', { ...claim, auto: 'true' })
  assert.equal(guest.state.me.rest, null)
  for (const c of guests.slice(1)) c.send('sit', claim)
  assert.equal(guest.state.me.rest, 'crown-5')
  assert.equal(guests.at(-1).state.me.rest, null)
  assert.match(guests.at(-1).notices.at(-1), /No free chair/)
  assert.deepEqual(
    guests
      .slice(0, -1)
      .map((c) => c.state.me.rest)
      .sort(),
    seatsAt('crown')
      .map((c) => c.id)
      .sort(),
  )
  assert.ok(guests.every((c) => c.state.lobby.key === code))
})

test('automatic placement checks each replacement for reach before a game and cannot substitute a sofa', (t) => {
  const { connect, advance } = room(t),
    a = connect(),
    b = connect()
  a.move(0, 4)
  b.move(0, 5)
  a.sit('crown-1')
  b.send('sit', { id: 'crown-1', auto: true })
  const target = placeById(b.state.me.rest)
  assert.equal(target.table, 'crown')
  assert.notEqual(target.id, 'crown-1')
  assert.notEqual(target.id, 'crown-5')
  assert.ok(Math.hypot(target.x, target.z - 5) <= 6)
  advance(500)
  a.move(23, 6)
  b.move(23, 6)
  a.sit('sofa-3')
  b.send('sit', { id: 'sofa-3', auto: true })
  assert.equal(a.state.me.rest, 'sofa-3')
  assert.equal(b.state.me.rest, null)
})

test('chair and counter reach include the boundary, reject one centimetre beyond it and ignore stale keys', (t) => {
  const { connect } = room(t),
    a = connect()
  const chair = placeById('crown-1'),
    counter = placeById('home-tea')
  a.move(chair.x, chair.z + 6.01)
  a.sit(chair.id)
  assert.equal(a.state.me.rest, null)
  a.move(chair.x, chair.z + 6)
  a.send('sit', { id: chair.id, key: 'stale' })
  assert.equal(a.state.me.rest, null)
  a.sit(chair.id)
  assert.equal(a.state.me.rest, chair.id)
  a.move(counter.x + 5.01, counter.z)
  a.send('serve', { id: 'water' })
  assert.equal(a.state.me.rest, null)
  assert.equal(a.state.me.holding, null)
  a.move(counter.x + 5, counter.z)
  a.send('serve', { id: 'water' })
  assert.equal(a.state.me.holding, 'water')
  a.gesture('toast')
  a.send('returnCup')
  assert.equal(a.state.me.holding, null)
  assert.equal(a.state.me.motion, null)
})

test('private invitations permit remote seats only at the current game, with no effect on sealed actions or records', (t) => {
  const { connect, h, db } = room(t)
  const a = connect(),
    b = connect()
  a.move(0, 4)
  b.move(48, 0)
  a.send('create', { game: 'crown', mode: 'private' })
  a.sit('crown-1')
  b.sit('crown-6')
  assert.equal(b.state.me.rest, null)
  b.send('join', { code: a.state.lobby.key })
  const { key } = b.state.match
  assert.equal(a.state.match.partnerId, null)
  assert.equal(b.state.match.partnerId, null)
  b.sit('five-0')
  assert.equal(b.state.me.rest, null)
  b.sit('crown-6')
  assert.equal(a.state.me.rest, 'crown-1')
  assert.equal(b.state.me.rest, 'crown-6')
  assert.equal(b.state.me.x, 48)
  b.send('act', { id: '7', rev: 0, key })
  b.gesture('wave')
  assert.equal(b.state.match.sealed, '7')
  assert.equal(a.state.match.sealed, null)
  assert.equal(db.matches[key].record.events.length, 1)
  a.send('resign', { key })
  a.send('dismiss', { key })
  b.send('dismiss', { key })
  assert.equal(a.state.me.rest, null)
  assert.equal(b.state.me.rest, null)
  assert.equal(h.completed.length, 1)
  assert.doesNotMatch(JSON.stringify(h.completed), /rest"|motion"|holding"|wave|crown-6/)
})

test('an adjacent room and a Council partition block a nearby chair', (t) => {
  const { connect, advance } = room(t),
    a = connect()
  for (const [x, z, id] of [
    [-13, -2, 'mill-2'],
    [15, 25, 'pact-1'],
  ]) {
    a.move(x, z)
    const p = a.visible(a),
      place = placeById(id)
    assert.equal(p.x, x)
    assert.equal(p.z, z)
    assert.ok(Math.hypot(p.x - place.x, p.z - place.z) < 6)
    a.sit(id)
    assert.equal(a.state.me.rest, null)
    assert.match(a.notices.at(-1), /Walk closer/)
    advance(1000)
  }
})

test('the practice partner ID identifies the assigned house actor only for the participant outside a season', (t) => {
  const { connect } = room(t),
    a = connect(),
    bystander = connect()
  a.move(-4, 2)
  a.send('partner', { to: 'bot0' })
  a.send('create', { game: 'crown', mode: 'practice' })
  assert.equal(a.state.match.partnerId, 'bot0')
  assert.equal('partnerId' in bystander.visible(a), false)
  a.send('resign')
  a.send('dismiss')
  a.send('create', { game: 'crown', mode: 'practice', config: { count: 4, group: false } })
  a.send('ready')
  assert.equal(a.state.match.names.length, 2)
  assert.equal(a.state.match.partnerId, null)
})

test('a cancelled lobby releases all its guests, and a disconnected socket cannot reclaim a new occupant', (t) => {
  const { connect, advance } = room(t)
  let a = connect()
  const b = connect()
  a.move(0, 4)
  b.move(48, 0)
  a.send('create', { game: 'crown', mode: 'private', config: { count: 4 } })
  const key = a.state.lobby.key
  b.send('join', { code: key })
  b.sit('crown-6')
  assert.equal(b.state.me.rest, 'crown-6')
  a.send('leaveLobby', { key })
  assert.equal(b.state.me.rest, null)
  a.sit('crown-1')
  const stale = a
  a = a.rejoin()
  stale.send('rise')
  stale.disconnect()
  assert.equal(a.state.me.rest, 'crown-1')
  a.disconnect()
  b.move(0, 4)
  advance(500)
  b.sit('crown-1')
  assert.equal(b.state.me.rest, 'crown-1')
  const back = a.rejoin()
  assert.equal(back.state.me.rest, null)
  assert.equal(back.visible(b).rest, 'crown-1')
})

test('server validates owner, placement, approved gestures, cooldowns, expiry and server timestamps', (t) => {
  const { connect, advance } = room(t),
    a = connect(),
    b = connect()
  a.move(0, 4)
  a.send('sit', { owner: b.user, id: 'crown-1' })
  for (const id of [null, 4, {}, 'home-tea', 'missing', 'bed-1', 'eclipse-0']) a.sit(id)
  assert.equal(a.state.me.rest, null)
  for (const id of ['toast', 'sip', 'eat', 'unknown', {}, null]) a.gesture(id)
  assert.equal(a.state.me.motion, null)
  const allowed = gestures.filter((g) => g.id !== 'toast')
  for (const { id } of allowed) {
    a.send('gesture', { id, at: -99, motion: { id: 'toast' }, item: 'tea' })
    const stamp = { id, at: Date.now() }
    assert.deepEqual(a.state.me.motion, stamp)
    assert.deepEqual(b.visible(a).motion, stamp)
    const before = b.frames
    for (let n = 0; n < 12; n++) a.gesture('wave')
    assert.equal(b.frames, before)
    advance(800)
  }
  advance(1599)
  assert.ok(a.state.me.motion)
  advance(1)
  assert.equal(a.state.me.motion, null)
  assert.equal(b.visible(a).motion, null)
  assert.equal('anchor' in b.visible(a), false)
})

test('supper is bound to the actual dining chair, independent of counter service', (t) => {
  const { connect, advance } = room(t)
  const a = connect(),
    b = connect()
  const tray = (id) => a.send('serve', { id: 'tea', tray: id })
  a.move(47, 27)
  tray('supper-3')
  assert.equal(a.state.me.holding, null)
  a.sit('supper-3')
  assert.equal(a.state.me.rest, 'supper-3')
  b.move(47, 27)
  b.send('serve', { id: 'coffee', tray: 'supper-3' })
  assert.equal(b.state.me.holding, null)
  a.send('serve', { id: 'tea' })
  assert.equal(a.state.me.holding, null)
  tray('supper-4')
  assert.equal(a.state.me.holding, null)
  tray('supper-3')
  assert.equal(a.state.me.holding, 'tea')
  assert.equal(b.visible(a).rest, 'supper-3')
  assert.equal(b.visible(a).holding, 'tea')
  a.send('sip')
  assert.equal(a.state.me.rest, 'supper-3')
  assert.equal(b.visible(a).motion.id, 'sip')
  advance(750)
  tray('supper-3')
  assert.equal(a.state.me.holding, null)
  assert.match(a.notices.at(-1), /Try ordering again/)
  const notices = a.notices.length
  tray('supper-3')
  assert.equal(a.notices.length, notices)
  advance(450)
  tray('supper-3')
  assert.equal(a.state.me.holding, 'tea')
  a.send('returnCup')
  advance(1200)
  a.sit('supper-4')
  assert.equal(a.state.me.rest, 'supper-4')
  tray('supper-3')
  assert.equal(a.state.me.holding, null)
  a.send('rise')
  tray('supper-4')
  assert.equal(a.state.me.holding, null)
  advance(500)
  a.move(23, 6)
  a.sit('sofa-3')
  assert.equal(a.state.me.rest, 'sofa-3')
  tray('sofa-3')
  assert.equal(a.state.me.holding, null)
  a.send('serve', { id: 'water' })
  assert.equal(a.state.me.holding, 'water')
})

test('serve, raise and consume one approved drink or cake at a time without relaying client item data', (t) => {
  const { connect, advance, db } = room(t),
    a = connect(),
    b = connect()
  a.send('serve', { id: 'tea' })
  assert.equal(a.state.me.holding, null)
  a.move(23, 6)
  a.send('serve', { id: 'mystery' })
  assert.equal(a.state.me.holding, null)
  for (const { id } of refreshments) {
    a.send('serve', { id })
    assert.equal(a.state.me.holding, id)
    assert.equal(b.visible(a).holding, id)
    a.gesture('toast')
    assert.equal(a.state.me.motion?.id ?? null, id === 'cake' ? null : 'toast')
    const now = Date.now()
    a.send('sip', { id: 'forged' })
    const event = { id: id === 'cake' ? 'eat' : 'sip', at: now, item: id }
    assert.equal(a.state.me.holding, null)
    assert.deepEqual(a.state.me.motion, event)
    assert.deepEqual(b.visible(a).motion, event)
    a.send('serve', { id })
    a.send('sip')
    assert.deepEqual(a.state.me.motion, event)
    assert.equal(a.state.me.holding, null)
    advance(2400)
    assert.equal(b.visible(a).motion, null)
  }
  a.send('serve', { id: 'tea' })
  advance(1200)
  a.send('serve', { id: 'coffee' })
  assert.equal(a.state.me.holding, 'tea')
  a.send('returnCup')
  assert.equal(b.visible(a).holding, null)
  a.send('serve', { id: 'water' })
  a.disconnect()
  assert.equal(a.rejoin().state.me.holding, null)
  assert.equal(db.presence, undefined)
})

test('a route from spawn reaches every chair, bed, sofa, stool and counter via the gate and clear walkways', (t) => {
  const { connect, advance } = room(t),
    a = connect()
  let from = a.state.me
  function approach(place) {
    // Match the house action's target radius and the walking clearance.
    const path = route(from, place, place.id === 'seal' ? 3 : 0.59 + 1.54, a.state.me.open)
    assert.ok(path?.length, 'No path to ' + place.id)
    for (const waypoint of path) {
      assert.ok(traversable(from, waypoint, a.state.me.open), 'Blocked path to ' + place.id)
      a.move(waypoint.x, waypoint.z)
      from = waypoint
    }
    return from
  }
  approach(table('seal'))
  a.send('unlock', { code: '739' })
  assert.ok(a.state.me.open)
  const checked = new Set()
  for (const place of places) {
    if (!['chair', 'sofa', 'stool', 'bed', 'service'].includes(place.kind)) continue
    assert.equal(placeById(place.id), place)
    const { x, z } = approach(place)
    if (place.kind === 'service') {
      a.send('serve', { id: 'tea' })
      assert.equal(a.state.me.holding, 'tea', place.id)
      a.send('returnCup')
    } else {
      a.sit(place.id)
      assert.equal(a.state.me.rest, place.id)
      assert.equal(a.state.me.x, x)
      assert.equal(a.state.me.z, z)
      a.send('rise')
    }
    checked.add(place.kind)
    advance(1200)
  }
  assert.equal(checked.size, 5)
})

for (const mode of ['sqlite', 'preview'])
  test(
    mode + ' restores a practice game without stale chair, toast or drink after process loss',
    { timeout: 30000 },
    async (t) => {
      const start = servers(t, mode),
        first = await start(),
        a = await first.open()
      a.sendAction('move', { x: 23, z: 6, yaw: 0 })
      a.sendAction('serve', { id: 'coffee' })
      a.sendAction('move', { x: 0, z: 4, yaw: 0 })
      a.sendAction('create', { game: 'crown', mode: 'practice' })
      a.sendAction('sit', { id: 'crown-1' })
      a.sendAction('gesture', { id: 'toast' })
      await until(() => a.s.match && a.s.me.rest && a.s.me.motion?.id === 'toast')
      const { key } = a.s.match
      assert.match(a.s.match.partnerId, /^bot\d+$/)
      assert.equal(a.s.me.holding, 'coffee')
      const auth = { token: a.token, receipt: a.s.receipt }
      if (mode === 'preview') assert.ok(auth.receipt)
      await first.crash()
      const second = await start(),
        back = await second.open(auth)
      assert.equal(back.s.me.id, a.s.me.id)
      assert.equal(back.s.match.key, key)
      assert.equal(back.s.match.partnerId, a.s.match.partnerId)
      assert.equal(back.s.me.rest, null)
      assert.equal(back.s.me.motion, null)
      assert.equal(back.s.me.holding, null)
      const b = await second.open()
      b.sendAction('move', { x: 0, z: 4, yaw: 0 })
      b.sendAction('sit', { id: 'crown-1' })
      await until(() => b.s.me.rest === 'crown-1')
    },
  )

for (const mode of ['sqlite', 'pg'])
  test(
    mode + ' one physical seat across simultaneous claims, public drink, disconnect and reassignment',
    { skip: mode === 'pg' && !process.env.TEST_DATABASE_URL, timeout: 60000 },
    async (t) => {
      const start = servers(t, mode)
      const host = await start(),
        guest = mode === 'pg' ? await start() : host
      const [a, b] = await Promise.all([host.open(), guest.open()])
      for (const c of [a, b]) {
        c.on('people', (all) => (c.people = all))
        c.on('notice', (message) => (c.notice = message))
        c.person = (peer) => c.people?.find((p) => p.id === peer.s.me.id)
        c.sendAction('move', { x: 0, z: 4, yaw: 0 })
      }
      await until(() => [a, b].every((c) => c.person(a)?.z === 4 && c.person(b)?.z === 4))
      for (const c of [a, b]) c.sendAction('sit', { id: 'crown-1' })
      await until(
        () => [a, b].some((c) => c.s.me.rest) && [a, b].some((c) => c.notice?.includes('Someone else')),
      )
      const [owner, other] = a.s.me.rest ? [a, b] : [b, a]
      await until(() => [owner, other].every((c) => c.person(owner)?.rest === 'crown-1'))
      assert.equal(other.s.me.rest, null)
      assert.equal(owner.s.me.rest, 'crown-1')
      assert.equal(owner.people.filter((p) => p.rest === 'crown-1').length, 1)
      owner.sendAction('gesture', { id: 'wave' })
      await until(() => other.person(owner)?.motion?.id === 'wave')
      const token = owner.token
      owner.close()
      await until(() => !other.person(owner))
      other.sendAction('sit', { id: 'crown-1' })
      await until(() => other.s.me.rest === 'crown-1')
      const back = await host.open({ token })
      assert.equal(back.s.me.rest, null)
      assert.equal(back.s.me.motion, null)
      other.sendAction('move', { x: 23, z: 6, yaw: 0 })
      other.sendAction('serve', { id: 'tea' })
      await until(() => other.s.me.holding === 'tea')
      assert.equal(other.s.me.rest, null)
      back.on('people', (people) => (back.people = people))
      other.sendAction('sip')
      await until(
        () =>
          other.s.me.motion?.item === 'tea' &&
          back.people?.find((p) => p.id === other.s.me.id)?.motion?.item === 'tea',
      )
      assert.equal(other.s.me.holding, null)
      await until(() => other.s.me.motion === null)
      other.sendAction('move', { x: 0, z: 4, yaw: 0 })
      other.sendAction('create', { game: 'crown', mode: 'private' })
      await until(() => other.s.lobby)
      back.sendAction('join', { code: other.s.lobby.key })
      await until(() => other.s.match && back.s.match)
      for (const c of [other, back]) c.sendAction('sit', { id: 'crown-1', auto: true })
      await until(() => other.s.me.rest && back.s.me.rest)
      assert.deepEqual([other.s.me.rest, back.s.me.rest].sort(), ['crown-1', 'crown-5'])
      const successor = await (other === a ? guest : host).open({ token: other.token })
      await until(() => !other.connected)
      assert.equal(successor.s.me.rest, other.s.me.rest)
      successor.sendAction('gesture', { id: 'wave' })
      const posture = () => back.people?.find((p) => p.id === other.s.me.id)
      await until(() => posture()?.motion?.id === 'wave')
      assert.equal(posture().rest, successor.s.me.rest)
    },
  )

if (process.env.VESPER_LIFE_LEASE === '1' && process.env.TEST_DATABASE_URL)
  test(
    'pg a worker crash holds a seat only until the presence lease expires',
    { timeout: 60000 },
    async (t) => {
      const start = servers(t, 'pg'),
        one = await start(),
        two = await start()
      const a = await one.open(),
        b = await two.open()
      const token = a.token
      b.on('people', (all) => (b.people = all))
      b.on('notice', (text) => (b.notice = text))
      const seat = placeById('crown-6')
      for (const c of [a, b]) c.sendAction('move', { x: 0, z: 4, yaw: 0 })
      a.sendAction('sit', { id: seat.id })
      await until(
        () =>
          a.s.me.rest === seat.id && b.people?.some((p) => p.id === a.s.me.id && p.rest === seat.id),
      )
      await one.crash()
      b.sendAction('sit', { id: seat.id })
      await until(() => b.notice?.includes('Someone else'))
      assert.equal(b.s.me.rest, null)
      await delay(24000)
      await until(() => !b.people.some((p) => p.id === a.s.me.id))
      b.sendAction('sit', { id: seat.id })
      await until(() => b.s.me.rest === seat.id)
      const back = await two.open({ token })
      assert.equal(back.s.me.id, a.s.me.id)
      assert.equal(back.s.me.rest, null)
      assert.equal(b.s.me.rest, seat.id)
    },
  )

test('a wardrobe change updates peers, survives a return, and cannot overwrite another guest', (t)=>{
 const {connect}=room(t)
 const a=connect(), b=connect()
 const original=b.state.me.color
 for(let id=0;id<8;id++){
    a.send('wardrobe',{id})
    assert.equal(a.state.me.color,id)
    assert.equal(b.visible(a).color,id)
 }
 for(const id of [null,9,8,1.5,-1,'4',{},[]]) a.send('wardrobe',{id})
 a.send('wardrobe',{id:3,owner:b.user})
 assert.equal(a.state.me.color,7)
 assert.equal(b.state.me.color,original)
 a.disconnect()
 assert.equal(a.rejoin().state.me.color,7)
})
