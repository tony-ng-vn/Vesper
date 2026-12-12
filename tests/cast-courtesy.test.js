import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createCompany, strolls } from '../public/cast.js'
import { placeById } from '../public/life.js'
import { clear, distance, level, roomAt } from '../public/plan.js'

function scene() {
  const figures = new Map()
  const company = createCompany(
    T,
    {},
    { velvetNR: { value: null } },
    { value: null },
    new T.Scene(),
    figures,
    level,
    roomAt,
    placeById,
  )
  function encounter(lane, side = 0, rate = 30) {
    for (const [id, f] of figures) company.remove(id, f)
    const [x, z, a, b, speed, pause, phase] = lane
    const length = Math.hypot(a - x, b - z),
      c = (a - x) / length,
      s = (b - z) / length
    const start = 2 * (length / speed + 0.534 + pause) * (1 - phase) + 0.71
    const d = Math.min(3.7, length * 0.65)
    const guest = {
      id: 'guest',
      x: x + d * c + s * side,
      z: z + d * s - c * side,
      yaw: Math.atan2(c, s),
      color: 2,
    }
    const eye = { x: guest.x + 2.4 * s, z: guest.z - 2.4 * c }
    assert.ok(clear(guest.x, guest.z, true))
    const walker = company.actor('visitor', 1, null, lane)
    const f = figures.get('visitor')
    company.actor(guest.id, guest.color, guest)
    function frame(n, still = false) {
      company.animate(
        eye,
        roomAt(eye.x, eye.z),
        1 / rate,
        start + n / rate,
        still,
        false,
        true,
        1700000000000 + (n * 1000) / rate,
      )
      assert.ok(walker.visible)
      return distance(walker.position, guest)
    }
    return { guest, walker, f, frame }
  }
  return { encounter, figures, ...company }
}

test('every ground-floor visitor gives a waiting guest space, then resumes when the aisle clears', () => {
  const c = scene()
  for (const lane of strolls.filter((a) => !a[11])) {
    const { frame, guest, f } = c.encounter(lane, 0, 15)
    let nearest = Infinity
    for (let i = 0; i < 110; i++) nearest = Math.min(nearest, frame(i))
    assert.ok(nearest > 1 && nearest < 1.5, String(lane))
    assert.equal(f.waiting, 1)
    const [left, right] = soles(f)
    assert.ok(distance(left, right) < 0.26, 'close the walking stance at rest')
    c.remove(guest.id, c.figures.get(guest.id))
    let passing = Infinity
    for (let i = 110; i < 145; i++) passing = Math.min(passing, frame(i))
    assert.equal(f.waiting, 0)
    assert.ok(passing < 0.1)
  }
})

function soles(f) {
  const { position: p, rotation: r, scale } = f.g
  // The projection sits four centimetres forward of the ankle.
  const feet = f.shadow.material.uniforms.sole.value
  return [0, 2].map((i) => {
    const x = feet.getComponent(i) * scale.x,
      z = (feet.getComponent(i + 1) - 0.04) * scale.z
    return {
      x: p.x + x * Math.cos(r.y) + z * Math.sin(r.y),
      z: p.z + z * Math.cos(r.y) - x * Math.sin(r.y),
    }
  })
}

test('a prolonged obstruction prompts a planted turn and a return along the same aisle', () => {
  const c = scene()
  for (const lane of strolls.filter((a) => !a[11])) {
    const { frame, walker, f } = c.encounter(lane)
    let last,
      feet,
      yaw,
      near = Infinity,
      away = false,
      slip = 0
    for (let i = 0; i <= 550; i++) {
      const gap = frame(i)
      near = Math.min(near, gap)
      assert.ok(gap > 1)
      const current = soles(f)
      if (i) {
        assert.ok(distance(last, walker.position) <= lane[4] / 30 + 0.00001, 'no teleport')
        const angle = walker.rotation.y - yaw
        if (f.returning)
          assert.ok(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < 0.14, 'no abrupt turn')
        const delta = Math.min(...current.map((p, j) => distance(p, feet[j])))
        slip = Math.max(slip, delta)
      }
      if (gap > near + 1) away = true
      feet = current
      yaw = walker.rotation.y
      last = { x: walker.position.x, z: walker.position.z }
    }
    assert.ok(slip < 0.002, 'unsupported step larger than 2 mm')
    assert.ok(away, String(lane))
  }
})

test('the visitor watches the guest, then sees the chair instead of the stored walking point', () => {
  const c = scene(),
    lane = strolls.find((a) => a[1] === -7.5)
  const { frame, f, guest, walker } = c.encounter(lane, 0.35)
  for (let i = 0; i < 195; i++) frame(i)
  assert.ok(f.bearing > 0.15)
  const before = walker.position.clone()
  guest.rest = 'orbit-2'
  guest.yaw = placeById(guest.rest).yaw
  for (let i = 195; i < 247; i++) frame(i)
  assert.equal(f.waiting, 0)
  assert.ok(walker.position.x > before.x + 1)
  const anchor = placeById(guest.rest)
  assert.equal(distance(c.figures.get(guest.id).g.position, anchor), 0)
  frame(248, true)
  const frozen = f.bone.packed.slice()
  frame(999, true)
  assert.deepEqual(f.bone.packed, frozen)
})

test('a blocked return route keeps the walker in place until there is a clear way out', () => {
  const c = scene()
  const lane = strolls.find((a) => a[1] === -7.5)
  const { frame, walker, f } = c.encounter(lane)
  for (let i = 0; i < 195; i++) frame(i)
  const at = walker.position.clone()
  const other = { id: 'other', x: at.x - 1.15, z: at.z, yaw: -Math.PI / 2, color: 0 }
  assert.ok(clear(other.x, other.z))
  c.actor(other.id, other.color, other)
  for (let i = 195; i < 548; i++) frame(i)
  assert.equal(f.waiting, 1)
  assert.ok(!f.returning)
  assert.ok(distance(at, walker.position) < 0.01)
  c.remove(other.id, c.figures.get(other.id))
  for (let i = 548; i < 700; i++) frame(i)
  assert.ok(walker.position.x < at.x - 1)
})
