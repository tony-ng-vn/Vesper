import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import { createCompany, patrol, strolls } from '../public/cast.js'
import { places, placeById, refreshments } from '../public/life.js'
import { level, residents, roomAt } from '../public/plan.js'
import { guestStyles } from '../public/wardrobe.js'

const epoch = 1777777777000
const chair = placeById('crown-4')
const arena = roomAt(chair.x, chair.z)
const beside = { x: chair.x + 2, z: chair.z + 2 }
const person = () => ({
  x: chair.x + Math.sin(chair.yaw) * 1.12,
  z: chair.z + Math.cos(chair.yaw) * 1.12,
  yaw: chair.yaw,
})
function make(step, probe, direction) {
  const figures = new Map()
  const cast = new T.Scene()
  const company = createCompany(
    T,
    {},
    { velvetNR: { value: null } },
    { value: null },
    cast,
    figures,
    level,
    roomAt,
    placeById,
    step,
    probe,
    direction,
  )
  function frame(ms, reduced = false, viewer = beside, room = arena, free = true) {
    company.animate(viewer, room, 1 / 60, ms / 1000, reduced, true, free, epoch + ms)
  }
  return { ...company, figures, frame }
}
function point(f, id, x = 0, y = 0, z = 0) {
  return new T.Vector3(x, y, z).applyMatrix4(new T.Matrix4().fromArray(f.bone.packed, 16 * id))
}
function grip(f, i) {
  return point(f, 13 + i, i ? 0.214 : -0.214, 0.706, 0.099)
}
function close(a, b, note) {
  assert.ok(Math.abs(a - b) < 0.00001, note + ' ' + a + ' vs ' + b)
}

test('Every seat uses its measured height, heading and room without changing the walking point', () => {
  const c = make(),
    p = person(),
    g = c.actor('guest', 1, p),
    f = c.figures.get('guest')
  const support = new Set()
  for (const seat of places) {
    if (seat.kind === 'service') continue
    const before = Object.freeze({ ...p, yaw: seat.yaw, rest: seat.id })
    f.person = before
    c.frame(30, true, { x: seat.x + 2, z: seat.z }, roomAt(seat.x, seat.z))
    support.add(seat.kind)
    assert.equal(f.person, before)
    assert.ok(g.visible, seat.id)
    close(g.position.x, seat.x, 'pivot x')
    close(g.position.z, seat.z, 'pivot z')
    close(Math.cos(g.rotation.y - seat.yaw), -1, 'face centre')
    const height = seat.height + level(seat.x, seat.z) - g.position.y
    close(point(f, 0, 0, 0.885, 0).y, height + 0.091, 'hip')
    close(f.body.material.uniforms.seat.value.y, height, 'cushion')
    assert.ok(f.headHeight > height + 0.83 && f.headHeight < height + 1.04, seat.id)
    assert.ok(f.bone.packed.every(Number.isFinite))
    for (const i of [0, 1]) {
      const x = i ? 0.09 : -0.09
      assert.ok(point(f, 3 + i, x, 0.449, 0).z > 0.35, 'knee ' + seat.id)
      close(point(f, 3 + i, x, 0.449, 0).distanceTo(point(f, 5 + i, x, 0.449, 0)), 0, 'knee seam')
      close(point(f, 5 + i, x, 0.094, 0).distanceTo(point(f, 7 + i, x, 0.094, 0)), 0, 'ankle seam')
    }
  }
  assert.deepEqual(support, new Set(['chair', 'sofa', 'stool', 'bed']))
  f.person = { ...p, rest: 'kitchen-tea' }
  c.frame(120, true)
  close(g.position.x, p.x, 'service remains standing')
  close(g.position.z, p.z, 'service remains standing')
})

test('Sitting, looking round and rising animate locally. Reduced motion and late joins settle immediately', () => {
  const c = make(),
    p = person(),
    g = c.actor('guest', 2, p),
    f = c.figures.get('guest')
  c.frame(0)
  const home = g.position.clone(),
    oldHeading = g.rotation.y
  p.rest = chair.id
  c.frame(15)
  c.frame(385)
  const u = f.body.material.uniforms.seat.value
  assert.ok(u.x > 0 && u.x < 1)
  const crossing =
    (g.position.x - chair.x) * Math.cos(oldHeading) - (g.position.z - chair.z) * Math.sin(oldHeading)
  assert.ok(Math.abs(crossing) > 0.38, 'move round chair back')
  c.frame(735)
  close(u.x, 1, 'sit')
  const seated = point(f, 2, 0, 1.66, 0.11)
  p.yaw += 1.5
  for (let i = 0; i < 64; i++) c.frame(750 + i * 17)
  assert.ok(point(f, 2, 0, 1.66, 0.11).distanceTo(seated) > 0.12)
  close(g.rotation.y, oldHeading, 'fixed torso pivot')
  p.rest = null
  c.frame(1900)
  c.frame(2120)
  assert.ok(u.x > 0 && u.x < 1)
  c.frame(2700)
  close(g.position.distanceTo(home), 0, 'exact return')
  p.rest = chair.id
  c.frame(2900, true)
  close(u.x, 1, 'reduced seat')
  c.actor('late', 1, { ...p })
  c.frame(2940)
  const late = c.figures.get('late')
  close(late.g.position.z, chair.z, 'late join')
  close(late.body.material.uniforms.seat.value.x, 1, 'late join')
})

test('A seated practice partner keeps the named resident’s costume with free hands', () => {
  const c = make()
  for (const [index, r] of residents.entries()) {
    c.actor(r.id, index)
    c.actor('practice', index, { ...person(), rest: chair.id, residentIndex: index })
    c.frame(0, true)
    const f = c.figures.get('practice'),
      resident = c.figures.get(r.id)
    assert.deepEqual(f.g.scale, resident.g.scale)
    assert.equal(f.cut, resident.cut)
    assert.deepEqual(
      f.body.material.uniforms.palette.value,
      resident.body.material.uniforms.palette.value,
    )
    assert.ok(f.visitor)
    assert.ok(!f.ware)
    close(
      f.g.position.y + point(f, 0, 0, 0.885, 0).y * f.g.scale.y,
      chair.height + 0.091 * f.g.scale.y,
      'scaled seat',
    )
    c.remove(r.id, resident)
    c.remove('practice', f)
  }
})

test('Wave, nod, bow and applause use the house clock and preserve elbow and wrist joins', () => {
  for (const rest of [null, chair.id]) {
    const c = make(),
      p = { ...person(), rest }
    c.actor('guest', 0, p)
    const f = c.figures.get('guest')
    c.frame(0)
    const brow = point(f, 2, 0, 1.7, 0.1),
      shoulder = point(f, 1, 0, 1.385, 0)
    p.motion = { id: 'nod', at: epoch }
    c.frame(625)
    assert.ok(point(f, 2, 0, 1.7, 0.1).y < brow.y - 0.025)
    p.motion = { id: 'bow', at: epoch + 2000 }
    c.frame(2000)
    c.frame(2900)
    assert.ok(point(f, 1, 0, 1.385, 0).z > shoulder.z + 0.083)
    p.motion = { id: 'wave', at: epoch + 4000 }
    c.frame(4000)
    c.frame(4800)
    const raised = grip(f, 0),
      active = f.activity
    assert.ok(raised.y > shoulder.y + 0.2)
    p.motion = { id: 'clap', at: epoch + 4810 }
    c.frame(4810)
    assert.notEqual(f.activity, active)
    assert.ok(grip(f, 0).distanceTo(raised) < 0.012, 'no jump when interrupting a wave')
    for (let i = 0; i < 120; i++) {
      c.frame(4810 + (i * 1000) / 60)
      for (const j of [0, 1]) {
        const s = j ? 1 : -1
        close(
          point(f, 9 + j, s * 0.256, 1.067, -0.018).distanceTo(
            point(f, 11 + j, s * 0.256, 1.067, -0.018),
          ),
          0,
          'elbow',
        )
        close(
          point(f, 11 + j, s * 0.252, 0.789, 0.091).distanceTo(
            point(f, 13 + j, s * 0.252, 0.789, 0.091),
          ),
          0,
          'wrist',
        )
      }
    }
    for (const hit of [540, 920, 1300, 1680]) {
      c.frame(4810 + hit)
      assert.ok(grip(f, 0).distanceTo(grip(f, 1)) < 0.05)
      c.frame(4810 + hit + 150)
      assert.ok(grip(f, 0).distanceTo(grip(f, 1)) > 0.187)
    }
    c.frame(7280)
    assert.ok(grip(f, 0).y < shoulder.y - 0.245)
  }
})

test('Crockery follows the glove, stays level until a sip, and leaves with the consumed item', () => {
  const c = make(),
    p = person(),
    g = c.actor('guest', 2, p),
    f = c.figures.get('guest')
  let t = 1000
  c.frame(0)
  const models = new Set()
  for (const { id } of refreshments) {
    const cake = id === 'cake'
    p.motion = null
    p.holding = id
    c.frame(t)
    assert.ok(f.ware)
    assert.equal(g.children.length, 3)
    const shape = f.ware.geometry
    assert.ok(shape.index.count / 3 < 1400)
    assert.ok(shape.attributes.position.array.every(Number.isFinite))
    assert.ok(shape.attributes.normal.array.every(Number.isFinite))
    models.add(shape)
    for (let i = 0; i <= 10; i++) {
      c.frame(t + i * 47)
      close(point(f, 15).distanceTo(grip(f, 1)), 0, 'grip at pickup')
    }
    c.actor('other', 3, { ...p })
    c.frame(t + 500)
    assert.equal(c.figures.get('other').ware.geometry, shape)
    assert.notEqual(c.figures.get('other').ware.material, f.ware.material)
    c.remove('other', c.figures.get('other'))
    if (!cake) {
      p.motion = { id: 'toast', at: epoch + t + 580 }
      c.frame(t + 1500)
      assert.ok(point(f, 15).y > 1.48)
      close(point(f, 15, 0, 1, 0).z - point(f, 15).z, 0, 'level toast')
    }
    p.motion = { id: cake ? 'eat' : 'sip', at: epoch + t + 2800, item: id }
    p.holding = null
    c.frame(t + 2800)
    c.frame(t + 3840)
    assert.equal(f.ware.geometry, shape)
    close(point(f, 15).distanceTo(grip(f, 1)), 0, 'grip in use')
    const mouth = point(f, 2, 0, 1.546, 0.114)
    let gap = 1
    const pos = shape.attributes.position
    for (let i = 0; i < pos.count; i++)
      gap = Math.min(gap, point(f, 15, pos.getX(i), pos.getY(i), pos.getZ(i)).distanceTo(mouth))
    assert.ok(gap < 0.05, id + ' gap ' + gap)
    c.frame(t + 5010)
    assert.equal(f.ware, null)
    assert.equal(g.children.length, 2)
    t += 5700
  }
  assert.equal(models.size, refreshments.length)
})

test('Reduced motion holds a stable pose, keeps the seat and clears expired gestures', () => {
  const c = make(),
    p = { ...person(), holding: 'tea', rest: chair.id, motion: { id: 'toast', at: epoch } }
  c.actor('guest', 3, p)
  const f = c.figures.get('guest')
  c.frame(44, true)
  const pose = f.bone.packed.slice(),
    activity = f.activity
  c.frame(1730, true)
  assert.deepEqual(f.bone.packed, pose)
  assert.equal(f.activity, activity)
  c.frame(2240, true)
  assert.notEqual(f.activity, activity)
  assert.ok(f.ware && f.peer.sit === 1)
})

test('Footfalls follow actual lower-floor landings and respect pause, range and reduced motion', () => {
  const lane = strolls[0],
    start = patrol(lane, 0)
  const view = { x: start.x + 2, z: start.z - 2 },
    room = roomAt(view.x, view.z)
  for (const mode of ['normal', 'still', 'paused', 'distant']) {
    const steps = []
    const c = make((x, z) => steps.push({ x, z }))
    c.actor('walker', 1, null, lane)
    const f = c.figures.get('walker')
    for (let i = 0; i < 120; i++) {
      const before = steps.length
      c.frame(
        (i * 1000) / 30,
        mode === 'still',
        mode === 'distant' ? { ...view, x: view.x + 7 } : view,
        room,
        mode !== 'paused',
      )
      if (steps.length > before) {
        const { x, z } = steps.at(-1)
        assert.ok(Math.hypot(x - f.g.position.x, z - f.g.position.z) < 0.48)
        assert.ok(f.footStrike >= 0)
      }
    }
    if (mode === 'normal') assert.ok(steps.length >= 5 && steps.length <= 9, steps.length)
    else assert.equal(steps.length, 0, mode)
  }
})

test('All wearable styles swap in place without releasing a chair, a cup or an active wave', () => {
  const c = make(),
    p = { ...person(), rest: chair.id, color: 0, holding: 'tea', motion: { id: 'wave', at: epoch } }
  const g = c.actor('guest', 0, p),
    f = c.figures.get('guest')
  c.frame(650, true)
  const ware = f.ware
  const keys = new Set(),
    shapes = new Set(),
    colors = new Set()
  assert.deepEqual(
    guestStyles.map((s) => s.id),
    [0, 1, 2, 3, 4, 5, 6, 7],
  )
  for (const { id, dye, accent, name } of guestStyles) {
    f.person = Object.freeze({ ...p, color: id })
    c.frame(740, true)
    assert.ok(g.visible)
    assert.equal(f.g, g)
    assert.equal(f.peer.sit, 1)
    assert.equal(f.style, id)
    assert.equal(f.ware, ware)
    assert.equal(f.peer.gesture, 'wave')
    close(point(f, 15).distanceTo(grip(f, 1)), 0, 'held through costume change')
    const palette = f.body.material.uniforms.palette.value
    assert.equal(new T.Color().fromArray(palette, 0).getHexString(), dye.slice(1), name)
    assert.equal(new T.Color().fromArray(palette, 12).getHexString(), accent.slice(1), name)
    colors.add(dye)
    keys.add(f.activity)
    shapes.add(f.body.geometry)
    const bytes = readFileSync(new URL('../public/materials/guest-' + id + '.webp', import.meta.url))
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X', name)
    assert.ok(bytes[20] & 0x10, 'Missing alpha channel for ' + name)
    assert.equal(bytes.readUIntLE(24, 3) + 1, 384)
    assert.equal(bytes.readUIntLE(27, 3) + 1, 384)
    assert.ok(bytes.byteLength <= 30000, name)
  }
  assert.equal(colors.size, 8)
  assert.equal(keys.size, 8)
  assert.equal(shapes.size, 4, 'four shared cuts')
})

test('Optional room light reaches seated clothing and ceramicware, including a late load while frozen', () => {
  const samples = []
  let light
  const c = make(
    undefined,
    (x, y, z, room) => {
      samples.push({ x, y, z, room })
      return light
    },
    (x, y, z, room, out) => {
      if (!light) return
      out.set([0.125, 0.25, -0.375])
      return out
    },
  )
  c.actor('guest', 0, { ...person(), rest: chair.id, holding: 'water' })
  c.actor('bot0', 0)
  c.frame(0, true)
  const f = c.figures.get('guest'),
    resident = c.figures.get('bot0')
  const model = f.body.geometry
  assert.deepEqual(f.body.material.uniforms.houseLight.value.toArray(), [1, 1, 1])
  assert.deepEqual(f.body.material.uniforms.houseDirection.value.toArray(), [0, 0, 0])
  assert.equal(samples[0].room.id, chair.room)
  close(samples[0].y, chair.height + 0.516, 'seated chest height')
  const pose = f.bone.packed.slice()
  light = [0.89, 0.91, 1.03]
  c.frame(800, true)
  assert.deepEqual(f.body.material.uniforms.houseLight.value.toArray(), light)
  assert.deepEqual(f.ware.material.uniforms.houseLight.value.toArray(), light)
  assert.deepEqual(f.ware.material.uniforms.houseDirection.value.toArray(), [0.125, 0.25, -0.375])
  assert.deepEqual(resident.body.material.uniforms.houseLight.value.toArray(), light)
  assert.equal(f.body.geometry, model)
  assert.deepEqual(f.bone.packed, pose)
})
