import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { createCompany } from '../public/cast.js'
import { placeById } from '../public/life.js'
import { roomAt, level } from '../public/plan.js'
import { nameplates } from '../public/nameplates.js'

function crowd(count) {
  const figures = new Map()
  const cast = new T.Scene()
  const c = createCompany(
    T,
    {},
    { velvetNR: { value: null } },
    { value: null },
    cast,
    figures,
    level,
    roomAt,
    placeById,
  )
  const actors = []
  const room = roomAt(0, 0)
  const eye = { x: 0, z: 9 }
  function frame(ms, still = false) {
    c.animate(eye, room, 1 / 60, ms / 1000, still, false, true, ms)
  }
  for (let i = 0; i < count; i++) {
    const id = 'guest-' + i
    const person = { id, x: (i % 10) - 4.5, z: Math.floor(i / 10) - 9, yaw: i * 0.42, color: i % 8 }
    c.actor(id, person.color, person)
    actors.push(figures.get(id))
  }
  return { ...c, cast, actors, frame, eye }
}

test('A hundred visitors share one contact pass with individual footprints and seats', () => {
  const c = crowd(100)
  const [a, b] = c.actors
  a.person.rest = 'crown-4'
  b.person.holding = 'tea'
  c.frame(100)
  c.cast.updateMatrixWorld()
  const [batch] = c.cast.children.filter((m) => m.isInstancedMesh)
  assert.equal(batch.count, 100)
  const { feet, pressure, lightAngle } = batch.geometry.attributes
  assert.equal(pressure.getZ(0), 1)
  assert.equal(pressure.getZ(1), -1)
  assert.ok(b.ware)
  const transform = new T.Matrix4()
  for (const [i, f] of c.actors.entries()) {
    assert.ok(f.g.visible && !f.shadow.visible)
    batch.getMatrixAt(i, transform)
    const expected = f.shadow.matrixWorld.elements
    assert.ok(transform.elements.every((v, n) => Math.abs(v - expected[n]) < 1e-6))
    const { sole, strength, projection } = f.shadow.material.uniforms
    assert.deepEqual(
      Array.from(feet.array.slice(i * 4, i * 4 + 4)),
      sole.value.toArray().map(Math.fround),
    )
    assert.equal(pressure.getX(i), Math.fround(strength.value.x))
    assert.equal(lightAngle.getY(i), Math.fround(projection.value.y))
  }
  let disposed = 0
  for (const resource of [batch, batch.geometry, batch.material])
    resource.addEventListener('dispose', () => disposed++)
  for (const f of c.actors.slice(4)) c.remove(f.person.id, f)
  c.frame(120)
  assert.equal(disposed, 3)
  assert.ok(c.actors.slice(0, 4).every((f) => f.shadow.visible))
  assert.equal(c.cast.children.length, 4)
})

test('Distant guests reuse baked cloth and binding data, retain gestures and recover full detail', () => {
  const c = crowd(16)
  const before = c.actors.map((f) => f.body.geometry)
  c.frame(100)
  const bytes = readFileSync(new URL('../public/materials/cast-ao.bin', import.meta.url))
  assert.ok(c.light(Uint8Array.from(bytes).buffer))
  for (const [i, f] of c.actors.entries()) {
    const low = f.body.geometry
    assert.ok(f.far)
    assert.ok(low.index.count < before[i].index.count * 0.45)
    for (const key of ['position', 'seam', 'normal'])
      assert.equal(low.attributes[key], before[i].attributes[key])
    const { seam, position } = low.attributes
    assert.ok(low.index.array.every((n) => n < position.count))
    assert.ok(seam.array.some((v, n) => n % 4 === 3 && v > 63))
  }
  const f = c.actors[0]
  assert.notDeepEqual(f.bone.packed, c.actors[8].bone.packed)
  const rest = f.bone.packed.slice()
  c.frame(115)
  assert.deepEqual(f.bone.packed, rest)
  f.person.motion = { id: 'wave', at: 0 }
  c.frame(130)
  assert.notDeepEqual(f.bone.packed, rest)
  c.eye.x = f.person.x
  for (const [distance, near, far] of [
    [9.7, false, true],
    [8, false, false],
    [9.7, false, false],
    [4, true, false],
    [5.4, true, false],
    [8, false, false],
    [12, false, true],
  ]) {
    c.eye.z = f.person.z + distance
    c.frame(160, true)
    assert.equal(f.near, near)
    assert.equal(f.far, far)
    assert.equal(f.body.geometry === before[0], !near && !far)
  }
})

test('Nearby conversations get priority over arrival order and small movements retain names', () => {
  const entry = (id, d, x, npc = false) => ({ person: { id }, npc, x, y: 155, d, half: 30 })
  const guest = entry('guest', 3, 90)
  const known = entry('known', 3.2, 86)
  const host = entry('host', 4, 290, true)
  const others = [entry('far', 9, 290), entry('late', 5, 180)]
  const names = (people, prior = [], fits = () => true) =>
    nameplates(people, 390, new Set(prior), fits).map((n) => n.person.id)
  const all = [...others, known, guest, host]
  assert.deepEqual(names([...all]), ['host', 'guest'])
  assert.deepEqual(names([...all].reverse()), ['host', 'guest'])
  assert.deepEqual(names([...all], ['known']), ['host', 'known'])
  assert.deepEqual(
    names([...all], [], (x) => x < 240),
    ['guest', 'late'],
  )
})
