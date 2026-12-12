import assert from 'node:assert/strict'
import test from 'node:test'
import { clear, distance, level, rooms, traversable } from '../public/plan.js'
import { followPath, stickInput, strideGoal } from '../public/locomotion.js'

const neutral = stickInput(0, 0)
const frames = [1 / 120, 1 / 60, 1 / 50, 1 / 30, 1 / 20, 0.112, 0.16]
function seeded(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
function stride(p, keys, dt, open = true, thumb = neutral) {
  const q = strideGoal(p, keys, thumb, dt, open)
  const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8 : 4.68
  assert.ok(Number.isFinite(q.x) && Number.isFinite(q.z))
  assert.ok(clear(q.x, q.z, open) && traversable(p, q, open) && traversable(q, p, open))
  assert.ok(distance(p, q) <= speed * dt + 1e-9)
  return q
}

test('held input reaches walls, turns and departs without a key release', () => {
  // Living Quarters sofa, South Gardens boundary and locked Reliquary.
  const random = seeded(1)
  for (let i = 0; i < 3000; i++) {
    const side = i % 3,
      open = side !== 2,
      wall = [2, 81.4, -60][side]
    const dt = frames[i % frames.length]
    const keys = new Set([open ? 'KeyS' : 'KeyW'])
    if (i % 2) keys.add('ShiftRight')
    const start = {
      x: side === 0 ? 20.8 : random() * 2 - 1,
      z: wall - (open ? 1 : -1) * random() * dt * 4,
      yaw: 0,
    }
    const edge = stride(start, keys, dt, open)
    assert.ok(Math.abs(edge.z - wall) < 0.0001)
    const end = stride({ ...edge, yaw: Math.PI / 2 }, keys, dt, open)
    assert.ok(distance(edge, end) > 4.67 * dt)
  }
})

test('oblique approaches skim round fixtures without tunnelling or axial snagging', () => {
  const random = seeded(2),
    keys = new Set(['KeyW', 'ShiftLeft'])
  for (let i = 0; i < 3000; i++) {
    const dt = frames[i % frames.length],
      length = dt * 8
    // Crown's open southern edge and both South Gardens fountains.
    const crown = i % 3 === 0
    const a = (random() - 0.5) * (crown ? 0.88 : 2 * Math.PI)
    const x = Math.sin(a),
      z = Math.cos(a),
      sign = i % 2 ? 1 : -1
    const tx = z * sign,
      tz = -x * sign
    const radius = (crown ? 2.92 : 2.32) + random() * 0.35 * length
    const p = {
      x: (crown ? 0 : i % 3 === 1 ? 5.85 : -5.85) + x * radius,
      z: (crown ? 0 : 71.4) + z * radius,
      yaw: Math.atan2(0.8 * x - 0.6 * tx, 0.8 * z - 0.6 * tz),
    }
    const q = stride(p, keys, dt)
    assert.ok((q.x - p.x) * tx + (q.z - p.z) * tz > 0.45 * length)
  }
})

test('walk both ways over shared thresholds, including the stairs and short diagonal frames', () => {
  const random = seeded(3),
    keys = new Set(['KeyW'])
  const doors = rooms.flatMap((r) => rooms.filter((t) => distance(t, r) === 24).map((t) => [r, t]))
  for (let i = 0; i < 2000; i++) {
    const [r, t] = doors[i % doors.length],
      dt = frames[i % frames.length]
    const x = (t.x - r.x) / 24,
      z = (t.z - r.z) / 24,
      offset = random() * 3.6 - 1.8
    const p = {
      x: r.x + 11.99 * x + z * offset,
      z: r.z + 11.99 * z - x * offset,
      yaw: Math.atan2(-x, -z) + (random() - 0.5) * 0.4,
    }
    const q = stride(p, keys, dt)
    assert.ok(distance(t, q) < distance(r, q))
    assert.ok(Math.abs(level(p.x, p.z) - level(q.x, q.z)) <= distance(p, q) * 0.4 + 0.041)
  }
})

test('revoked final waypoint never becomes a successful arrival or an orientation change', () => {
  const random = seeded(4),
    target = { x: 0, z: -72, radius: 2 }
  for (let i = 0; i < 1000; i++) {
    const start = { x: random() * 2 - 1, z: -59.98, yaw: random(), pitch: 0 }
    const end = { x: start.x, z: -60.02 }
    const me = { ...start },
      path = [end],
      dt = frames[i % frames.length]
    assert.equal(followPath(me, path, target, dt, false), false)
    assert.deepEqual(me, start)
    assert.deepEqual(path, [end])
    assert.equal(followPath(me, path, target, dt, true), true)
    assert.equal(distance(me, end), 0)
    assert.equal(path.length, 0)
    assert.equal(me.yaw, Math.atan2(end.x - target.x, end.z - target.z))
    assert.equal(me.pitch, -0.226)
  }
})

test('thumb pressure controls walking speed and combined input stays within the speed limit', () => {
  assert.deepEqual(stickInput(3, -6), { right: 0, forward: 0 })
  assert.deepEqual(stickInput(NaN, 0), neutral)
  const random = seeded(5),
    none = new Set(),
    both = new Set(['KeyW', 'KeyD'])
  const p = { x: 0, z: 7.32, yaw: 0.33 }
  assert.equal(strideGoal(p, none, neutral, 1 / 60, true), undefined)
  for (let i = 0; i < 1000; i++) {
    const a = random() * Math.PI * 2,
      length = 7 + random() * 61
    const thumb = stickInput(Math.sin(a) * length, Math.cos(a) * length),
      dt = frames[i % frames.length]
    const q = stride(p, none, dt, true, thumb)
    const intended = 4.68 * dt * Math.min(1, (length - 7) / 27)
    assert.ok(Math.abs(distance(p, q) - intended) < 1e-9)
    stride(p, both, dt, true, thumb)
  }
})
