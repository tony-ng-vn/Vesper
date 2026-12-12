import assert from 'node:assert/strict'
import test from 'node:test'
import { randomBytes } from 'node:crypto'
import { emptyHouse, house } from '../server/network.js'
import { receipts } from '../server/vault.js'
import { tableArrival } from '../public/plan.js'

function fixture(t, preview = true) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  const db = emptyHouse()
  const vault = receipts(randomBytes(32).toString('hex'))
  let seals = 0
  const seal = vault.seal
  vault.seal = (...args) => {
    seals++
    return seal(...args)
  }
  const h = house(db, new Map(), preview ? vault : undefined)
  function enter(old) {
    const guest = {
      states: 0,
      emit(event, body) {
        if (event === 'welcome') this.token = body.token
        if (event === 'state') {
          this.s = structuredClone(body)
          this.states++
        }
      },
      send(verb, payload) {
        h.receive(this, { verb, owner: this.user, ...payload })
      },
      recover() {
        return vault.recover(emptyHouse(), this.token, this.s.receipt)
      },
    }
    h.connect(guest, { token: old?.token })
    return guest
  }
  return {
    enter,
    db,
    h,
    seals: () => seals,
    tick(ms) {
      t.mock.timers.tick(ms)
      h.tick()
    },
  }
}

test('preview walking saves the latest clear position after stopping, with no replay to another guest', (t) => {
  const { enter, seals, tick } = fixture(t)
  const a = enter(),
    b = enter()
  const landing = tableArrival('crown')
  a.send('move', landing)
  tick(749)
  assert.equal(seals(), 2)
  tick(1)
  assert.equal(seals(), 3)
  const restored = a.recover()
  assert.equal(restored.id, a.user)
  assert.equal(restored.z, landing.z)
  assert.equal(b.states, 1)
  assert.equal(b.recover().z, 7.32)
  a.send('move', landing)
  a.send('move', { ...landing, x: Infinity })
  a.send('move', { ...landing, z: 999 })
  tick(10000)
  assert.equal(seals(), 3)
})

test('a continuous ten-hertz walk has periodic snapshots plus one final idle save', (t) => {
  const { enter, seals, tick } = fixture(t)
  const a = enter()
  for (let n = 1; n <= 216; n++) {
    a.send('move', { x: 0, z: 7.32 - n / 100, yaw: n / 100 })
    tick(100)
    assert.equal(seals(), 1 + Math.floor(n / 50))
    if (n % 50 === 0) assert.equal(a.recover().yaw, n / 100)
  }
  tick(650)
  assert.equal(seals(), 6)
  assert.equal(a.recover().yaw, 2.16)
  tick(60000)
  assert.equal(seals(), 6)
})

test('owner replacement, leave and a table transition supersede earlier movement work', (t) => {
  const { enter, seals, h, tick } = fixture(t)
  const a = enter()
  const landing = tableArrival('crown')
  a.send('move', landing)
  const b = enter(a)
  tick(6000)
  assert.equal(seals(), 2)
  assert.equal(b.recover().z, landing.z)
  b.send('move', { ...landing, yaw: 0.2 })
  h.disconnect(a)
  tick(750)
  assert.equal(seals(), 3)
  b.send('move', { ...landing, yaw: 0.4 })
  b.send('create', { game: 'crown', mode: 'private' })
  assert.ok(b.s.lobby)
  const count = seals()
  b.send('move', { ...landing, yaw: 0.6 })
  tick(7000)
  assert.equal(seals(), count)
  b.send('leaveLobby', { key: b.s.lobby.key })
  b.send('move', landing)
  h.disconnect(b)
  const last = seals()
  tick(7000)
  assert.equal(seals(), last)
})

test('a durable house keeps the normal movement commit path without an idle private state', (t) => {
  const { enter, h, db, tick } = fixture(t, false)
  const a = enter()
  h.clean()
  const landing = tableArrival('crown')
  a.send('move', landing)
  assert.ok(h.changed())
  assert.equal(db.users[a.user].z, landing.z)
  h.clean()
  tick(6000)
  assert.equal(h.changed(), false)
  assert.equal(a.states, 1)
  assert.equal(a.s.receipt, undefined)
})

test('100 guests stopping together share bounded sweeps ahead of a returning walker', (t) => {
  const { enter, tick, seals } = fixture(t)
  const guests = Array.from({ length: 100 }, () => enter())
  const landing = tableArrival('crown')
  for (const guest of guests) guest.send('move', landing)
  tick(750)
  assert.equal(seals(), 116)
  guests[0].send('move', { ...landing, yaw: 1 })
  for (let i = 1; i <= 6; i++) {
    const prior = seals()
    tick(120)
    assert.ok(seals() - prior <= 16)
  }
  assert.equal(seals(), 200)
  for (const guest of guests) {
    assert.equal(guest.states, 2)
    assert.equal(guest.recover().z, landing.z)
  }
  tick(120)
  assert.equal(seals(), 201)
  assert.equal(guests[0].recover().yaw, 1)
})
