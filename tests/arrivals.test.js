import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clear,
  distance,
  roomAt,
  route,
  sight,
  table,
  tableArrival,
  tables,
  traversable,
} from '../public/plan.js'
import { seatsAt } from '../public/life.js'

function depart(start, open = false) {
  const target = table('crown')
  const path = route(start, target, target.radius + 1.54, open)
  assert.ok(path.length, 'No path from ' + JSON.stringify(start))
  let previous = start
  for (const p of path) {
    assert.ok(traversable(previous, p, open))
    for (let i = 1; i <= 32; i++)
      assert.ok(
        clear(
          previous.x + ((p.x - previous.x) * i) / 32,
          previous.z + ((p.z - previous.z) * i) / 32,
          open,
        ),
      )
    previous = p
  }
  assert.equal(roomAt(previous.x, previous.z).id, target.room)
  assert.ok(distance(previous, target) <= target.radius + 1.54)
}

test('every table arrival supports a return trip without a manual first step', () => {
  for (const t of tables) {
    const from = tableArrival(t.id)
    if (t.room === 'kitchen') {
      assert.equal(clear(from.x, Math.floor(from.z)), false)
      assert.equal(clear(from.x, Math.ceil(from.z)), false)
    }
    depart(from, t.room === 'vault')
  }
})

test('automatic routes can leave narrow aisles and still respect the locked gate', () => {
  for (const [x, z] of [
    [-13.71, 42.96],
    [-34.38, 53.01],
    [13.75, 52.69],
  ]) {
    const start = { x, z }
    depart(start)
    assert.deepEqual(route(start, table('eclipse'), 3.54, false), [])
  }
})

test('same-room invitations transfer a distant guest and keep a nearby guest in place', () => {
  const from = tableArrival('crown')
  assert.equal(tableArrival('crown', from), undefined)
  assert.deepEqual(tableArrival('mill', from), tableArrival('mill'))
  const limit = table('crown').radius + 3.3
  assert.equal(tableArrival('crown', { x: 0, z: limit }), undefined)
  assert.deepEqual(tableArrival('crown', { x: 0, z: limit + 0.01 }), from)
  for (const source of tables) {
    const start = tableArrival(source.id)
    for (const t of tables.filter((t) => t.room === source.room && t.id !== 'seal')) {
      const p = tableArrival(t.id, start) || start
      const r = roomAt(p.x, p.z)
      assert.equal(r.id, t.room)
      assert.ok(clear(p.x, p.z, true) && distance(p, t) <= t.radius + 3.3)
      assert.ok(sight(p, t, r))
      assert.ok(seatsAt(t.id).some((seat) => distance(p, seat) <= 6 && sight(p, seat, r)))
    }
  }
})

test('a Council partition requires a new approach even within ordinary table range', () => {
  const from = { x: 15.75, z: 25.75 }
  const t = table('pact')
  assert.ok(clear(from.x, from.z) && distance(from, t) < t.radius + 3.3)
  assert.equal(sight(from, t, roomAt(from.x, from.z)), false)
  assert.deepEqual(tableArrival(t.id, from), tableArrival(t.id))
})
