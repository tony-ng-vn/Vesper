import test from 'node:test'
import assert from 'node:assert/strict'
import { syncPosition } from '../public/renewal.js'
import { tableArrival, table } from '../public/plan.js'
import { emptyHouse, house } from '../server/network.js'
import {
  bindNavigation,
  me,
  walk,
  walkingTo,
  seated,
  setSeat,
  placeMe,
  replaceWalker,
} from '../public/navigation.js'

test('an unchanged arrival is sent once after a welcome-to-state gap, before opening the game', () => {
  const db = emptyHouse()
  const h = house(db, new Map())
  const guest = {
    emit(name, data) {
      if (name === 'state') this.s = data
    },
  }
  h.connect(guest, {})
  const landing = tableArrival('crown')
  let ready = false
  let accepted = 0
  const send = (verb, payload) => {
    if (!ready) return false
    h.receive(guest, { verb, owner: guest.user, ...payload })
    accepted++
    return true
  }
  let last = ''
  for (let n = 0; n < 3; n++) last = syncPosition(last, landing, send)
  assert.equal(last, '')
  assert.notEqual(db.users[guest.user].z, landing.z)
  ready = true
  for (let n = 0; n < 3; n++) last = syncPosition(last, landing, send)
  assert.equal(accepted, 1)
  assert.equal(db.users[guest.user].z, landing.z)
  send('create', { game: 'crown', mode: 'private' })
  assert.equal(guest.s.lobby.game, 'crown')
})

test('a refused position is never replayed after the player walks further or turns', () => {
  const sent = []
  const send = (verb, point) => sent.push(point)
  const first = { x: 0, z: 4, yaw: 0 }
  const last = syncPosition('', first, send)
  assert.equal(
    syncPosition(last, { ...first, z: 3.95 }, () => false),
    last,
  )
  const turned = { ...first, yaw: 0.7 }
  const next = syncPosition(last, turned, send)
  assert.equal(syncPosition(next, turned, send), next)
  assert.deepEqual(sent, [first, turned])
})

test('same-owner renewals keep a walk, a new owner starts at their own location without releasing their seat', () => {
  const first = { id: 'first', x: 0, z: 7.32, yaw: 0 }
  const next = { id: 'next', x: 0, z: 4, yaw: 0.8 }
  let rises = 0
  bindNavigation({ rise: () => rises++ })
  placeMe(first.x, first.z)
  assert.ok(walk(table('crown'), () => assert.fail('stale arrival')))
  replaceWalker(first, { ...first })
  assert.ok(walkingTo())
  replaceWalker(first, next)
  assert.equal(walkingTo(), null)
  assert.equal(me.z, next.z)
  assert.equal(me.yaw, next.yaw)
  setSeat('crown-1')
  assert.ok(seated())
  replaceWalker(next, first)
  assert.equal(seated(), null)
  assert.equal(rises, 0)
  assert.equal(me.z, first.z)
})
