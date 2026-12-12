import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { createCompany, laneFeet, patrol, strolls } from '../public/cast.js'
import { clear, distance, level, residents, roomAt, tables } from '../public/plan.js'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url))
const world = read('public/world.js').toString()
const decode = world.slice(world.indexOf('const kit = {}'), world.indexOf('function model('))
const kit = new Function('T', 'bytes', decode + ';decodeKit(bytes); return kit;')(
  T,
  Uint8Array.from(read('public/materials/atelier.bin')).buffer,
)
const occlusion = Uint8Array.from(read('public/materials/cast-ao.bin')).buffer

function make(models = kit) {
  const figures = new Map(),
    cast = new T.Scene()
  const company = createCompany(
    T,
    models,
    { velvetNR: { value: null } },
    { value: null },
    cast,
    figures,
    level,
    roomAt,
  )
  return { ...company, figures, cast }
}
const view = { x: 0, z: 2 },
  arena = roomAt(0, 0)

test('The stationary cast and occupied aisles clear walls, furniture and each other', () => {
  for (const r of residents) {
    assert.ok(clear(r.x, r.z), r.name)
    assert.ok(
      tables.every((t) => distance(r, t) > t.radius + 1),
      r.name,
    )
    assert.ok(
      residents.every((other) => r === other || distance(r, other) > 0.94),
      r.name,
    )
  }
  for (const [i, [x, z, a, b]] of strolls.entries()) {
    for (let j = 0; j <= 72; j++) {
      const point = { x: x + ((a - x) * j) / 72, z: z + ((b - z) * j) / 72 }
      assert.ok(clear(point.x, point.z), 'Blocked aisle ' + i)
      assert.ok(
        residents.every((r) => distance(r, point) > 0.94),
        'Resident on aisle ' + i,
      )
      for (const lane of strolls.slice(0, i)) {
        const [x0, z0, x1, z1] = lane
        const t = Math.min(
          1,
          Math.max(
            0,
            ((point.x - x0) * (x1 - x0) + (point.z - z0) * (z1 - z0)) /
              ((x1 - x0) ** 2 + (z1 - z0) ** 2),
          ),
        )
        assert.ok(
          distance(point, { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t }) > 0.84,
          'Overlapping aisle ' + i,
        )
      }
    }
  }
})

test('Walkers pause, turn without teleporting and plant a boot throughout each route', () => {
  const rate = 24
  for (const [i, lane] of strolls.entries()) {
    let prev,
      last,
      stationary = 0,
      turned = false
    const scale = 0.957
    const duration = 2 * (Math.hypot(lane[2] - lane[0], lane[3] - lane[1]) / lane[4] + lane[5] + 0.6)
    for (let frame = 0; frame <= duration * rate; frame++) {
      const pose = patrol(lane, frame / rate),
        feet = laneFeet(pose, i, scale)
      const c = Math.cos(pose.yaw),
        s = Math.sin(pose.yaw)
      if (prev) {
        assert.ok(distance(prev, pose) <= lane[4] / rate + 0.00001, 'Speed spike on aisle ' + i)
        const a = prev.yaw - pose.yaw
        assert.ok(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.25, 'Turn spike on aisle ' + i)
      }
      assert.ok(Math.min(feet[0].rise, feet[1].rise) < 1e-8)
      if (!pose.strength) stationary++
      if (feet.some((f) => Math.abs(f.yaw) > 0.05)) turned = true
      for (const [idx, f] of feet.entries()) {
        f.wx = pose.x + scale * (f.x * c + f.z * s)
        f.wz = pose.z + scale * (f.z * c - f.x * s)
        if (f.rise < 1e-12 && last?.[idx].rise < 1e-12) {
          assert.ok(
            Math.hypot(f.wx - last[idx].wx, f.wz - last[idx].wz) < 0.00001,
            'Sliding support on aisle ' + i,
          )
        }
      }
      prev = pose
      last = feet
    }
    assert.ok(stationary > 2 * rate && turned)
  }
})

test('Every costume uses the matching bake, one articulated mesh, one contact plane and stable LOD', () => {
  const c = make()
  assert.equal(c.light(occlusion.slice(0, 90)), false)
  assert.equal(c.light(occlusion), true)
  const detail = new Set()
  for (let i = 0; i < 8; i++) {
    const g = c.actor(i, i % 4, i >= 4 ? { x: 0, z: 0, yaw: -Math.PI } : null)
    const f = c.figures.get(i)
    assert.equal(g.children.length, 2)
    const far = f.body.geometry
    c.animate(view, arena, 0.1, 0, true, false)
    const close = f.body.geometry
    assert.notEqual(close, far)
    assert.ok(close.index.count / 3 < 20000)
    assert.ok(far.index.count / 3 < 3700)
    for (const shape of [far, close]) {
      detail.add(shape)
      const { position, seam } = shape.attributes
      assert.ok(position.array.every(Number.isFinite))
      assert.ok(
        seam.array.some((v, k) => k % 4 === 3 && v > 63),
        'Missing or stale garment bake ' + i,
      )
    }
    c.animate({ x: 0, z: 5.4 }, arena, 0.1, 1, true, false)
    assert.equal(f.body.geometry, close)
    c.animate({ x: 0, z: 6 }, arena, 0.1, 2, true, false)
    assert.equal(f.body.geometry, far)
    c.animate(view, arena, 0.1, 3, true, false)
    assert.equal(f.body.geometry, close)
    assert.ok(f.bone.packed.every(Number.isFinite))
    c.remove(i, f)
  }
  assert.equal(detail.size, 16)
  assert.equal(c.figures.size, 0)
  assert.equal(c.cast.children.length, 0)
})

test('All animated shoes touch the ground and hems clear it through a full stride', () => {
  const c = make()
  const v = new T.Vector3(),
    w = new T.Vector3()
  const lane = [0, 0, 0, 8, 1, 4, 0, -1, 1, 1, 7]
  for (let cut = 0; cut < 4; cut++) {
    c.actor(cut, cut, null, lane)
    const f = c.figures.get(cut)
    for (let frame = 0; frame <= 28; frame++) {
      const t = 0.8 + frame / 24
      c.animate({ x: 1, z: 1 }, arena, 1 / 24, t, false, false)
      const { seam, position } = f.body.geometry.attributes
      const matrices = Array.from({ length: 16 }, (_, i) =>
        new T.Matrix4().fromArray(f.bone.packed, i * 16),
      )
      let lowest = 1
      for (let j = 0; j < position.count; j++) {
        if (position.getY(j) > 0.52) continue
        v.fromBufferAttribute(position, j)
        w.copy(v)
        v.applyMatrix4(matrices[seam.getX(j)]).lerp(
          w.applyMatrix4(matrices[seam.getY(j)]),
          seam.getZ(j) / 255,
        )
        if (seam.getX(j) === 0) assert.ok(v.y > 0.012, 'Grounded fabric')
        lowest = Math.min(lowest, v.y)
      }
      assert.ok(Math.abs(lowest) < 0.0005, 'Sole height ' + lowest)
    }
    c.remove(cut, f)
  }
})

test('A resident greets a player and acknowledges a closed conversation once. Reduced motion stays still', () => {
  const c = make()
  c.actor('bot0', 0)
  const f = c.figures.get('bot0')
  const run = (sec, reduced = false, free = true) =>
    c.animate(view, arena, 0.1, sec, reduced, false, free)
  run(1)
  run(1.7)
  assert.ok(f.attention > 0.65 && f.hello > 0.98)
  run(4)
  assert.equal(f.hello, 0)
  c.greet('bot0')
  run(11, false, false)
  assert.equal(f.reply, 0)
  run(12)
  run(12.52)
  assert.ok(f.reply > 0.98)
  run(14)
  assert.equal(f.reply, 0)
  run(16, true)
  const pose = Array.from(f.bone.packed)
  c.greet('bot0')
  run(23, true)
  assert.deepEqual(Array.from(f.bone.packed), pose)
  run(24)
  assert.equal(f.reply, 0)
})

test('Missing workshop assets preserve visible figures and skip stale shading. Guests follow network poses independently', () => {
  const c = make({})
  const person = { x: 0, z: 0, yaw: 0 }
  c.actor('guest', 2, person)
  c.animate(view, arena, 0.05, 0, false, false)
  const f = c.figures.get('guest')
  const original = f.body.geometry.attributes.seam.array.slice()
  assert.ok(f.g.visible)
  c.light(occlusion)
  assert.deepEqual(f.body.geometry.attributes.seam.array, original)
  person.x = 0.83
  c.animate(view, arena, 0.05, 0.05, false, false)
  assert.ok(f.g.position.x > 0 && f.g.position.x < person.x)
  assert.ok(f.power > 0 && Math.abs(f.strafe) > 0.1)
  person.x = 24
  person.z = -48
  c.animate({ x: 24, z: -46 }, roomAt(person.x, person.z), 0.05, 0.1, false, false)
  assert.equal(f.g.position.y, level(person.x, person.z))
  assert.equal(f.power, 0)
  let disposed = 0
  for (const mesh of f.g.children) mesh.material.addEventListener('dispose', () => disposed++)
  c.remove('guest', f)
  assert.equal(disposed, 2)
})

test('A guest in an aisle gets priority. The visitor waits and restarts from the same spot', () => {
  const c = make(),
    lane = strolls[0]
  const start = patrol(lane, 0)
  const view = { x: start.x, z: start.z - 2.9 },
    room = roomAt(view.x, view.z)
  c.actor('aisle', 1, null, lane)
  const f = c.figures.get('aisle')
  const advance = (t) => c.animate(view, room, 1 / 30, t / 30, false, false)
  for (let i = 0; i < 180; i++) advance(i)
  assert.ok(f.waiting > 0.9)
  const still = f.g.position.z
  assert.ok(still - view.z > 1 && still - view.z < 1.4)
  for (let i = 180; i < 220; i++) advance(i)
  assert.ok(Math.abs(still - f.g.position.z) < 0.02)
  view.x += 1.63
  advance(220)
  assert.ok(Math.abs(still - f.g.position.z) < 0.04)
  for (let i = 221; i <= 261; i++) advance(i)
  assert.ok(f.g.position.z < still - 0.8)
  assert.equal(f.waiting, 0)
})

test('Raised spectators remain on the gallery decks at distance detail', () => {
  const c = make()
  for (const lane of strolls.filter((path) => path[11])) {
    const room = roomAt(lane[0], lane[1])
    const g = c.actor('gallery', 1, null, lane)
    const f = c.figures.get('gallery')
    for (let t = 0; t < 40; t += 0.3) {
      const me = patrol(lane, t)
      c.animate(me, room, 0.1, t, false, false)
      assert.ok(g.visible)
      assert.equal(g.position.y, room.id === 'arena' ? 5.71 : 4.375)
      assert.equal(f.near, false)
    }
    c.remove('gallery', f)
  }
})

test('Every named resident has a transparent 384 px portrait within the 30 kB budget', () => {
  for (const resident of residents) {
    const bytes = read('public/materials/cast-' + resident.id + '.webp')
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X', resident.name)
    assert.ok(bytes[20] & 0x10, 'Missing alpha channel for ' + resident.name)
    assert.equal(bytes.readUIntLE(24, 3) + 1, 384)
    assert.equal(bytes.readUIntLE(27, 3) + 1, 384)
    assert.ok(bytes.byteLength <= 30000, resident.name)
  }
})
