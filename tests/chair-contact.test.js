import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyHouse, house } from '../server/network.js'
import { seatsAt } from '../public/life.js'
import { clear, distance, roomAt, slide, tableArrival, tables, traversable } from '../public/plan.js'

function relative(seat, x, z) {
  const c = Math.cos(seat.yaw),
    s = Math.sin(seat.yaw)
  return {
    x: seat.x + (x * c + z * s) * seat.scale,
    z: seat.z + (z * c - x * s) * seat.scale,
  }
}

test('the loaded chair and its fallback exclude walking through the back and both posts', () => {
  for (const t of tables)
    for (const seat of seatsAt(t.id)) {
      for (const x of [-0.44, 0, 0.44])
        for (const z of [0.23, 0.35, 0.44]) {
          const post = relative(seat, x, z)
          assert.equal(clear(post.x, post.z, true), false, seat.id)
        }
      const aisle = relative(seat, 0, 1.2)
      if (!clear(aisle.x, aisle.z, true)) continue
      const goal = relative(seat, 0, 0.35)
      const stopped = slide(aisle, goal.x - aisle.x, goal.z - aisle.z, true)
      assert.ok(traversable(aisle, stopped, true))
      assert.ok(distance(stopped, seat) > 0.44 * seat.scale + 0.15, seat.id)
      assert.ok(distance(stopped, seat) < 0.9 * seat.scale, seat.id)
    }
})

test('a reconnect corrects old positions inside furniture and never opens a locked wing', () => {
  const db = emptyHouse(),
    sockets = new Map(),
    h = house(db, sockets)
  function connect(token) {
    const guest = {
      emit(type, data) {
        if (type === 'state') this.player = data.me
      },
    }
    h.connect(guest, { token })
    h.disconnect(guest)
    return db.users[guest.user]
  }
  const p = connect()
  for (const t of tables) {
    const seat = seatsAt(t.id)[0]
    if (!seat) continue
    p.open = t.room === 'vault'
    const old = relative(seat, 0, 0.35)
    Object.assign(p, old)
    connect(p.token)
    assert.ok(clear(p.x, p.z, p.open))
    assert.equal(roomAt(p.x, p.z).id, t.room)
    assert.equal(distance(p, tableArrival(t.id)), 0)
    const saved = { x: p.x, z: p.z, yaw: 0.872 }
    Object.assign(p, saved)
    connect(p.token)
    assert.equal(distance(p, saved), 0)
    assert.equal(p.yaw, saved.yaw)
  }
  p.open = false
  Object.assign(p, relative(seatsAt('eclipse')[0], 0, 0.35))
  connect(p.token)
  assert.ok(clear(p.x, p.z, false))
  assert.notEqual(roomAt(p.x, p.z).id, 'vault')
})

test('a long frame can glide from a Mint table to its next chair without discarding the tangent', () => {
  const p = { x: 31.6, z: 41.6 }
  const short = slide(p, -0.4, -0.1)
  const long = slide(p, -0.8, -0.2)
  assert.ok(traversable(p, long) && traversable(long, p))
  assert.ok(distance(p, long) > 0.27)
  assert.ok(distance(short, long) < 0.0001)
})
