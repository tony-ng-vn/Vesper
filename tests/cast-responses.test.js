import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { createCompany } from '../public/cast.js'
import { level, roomAt } from '../public/plan.js'

const epoch = 1788000000000
const origin = { x: 0, z: 2, yaw: 0 }
const relative = (f, bone, x = 0, y = 0, z = 0) =>
  new T.Vector3(x, y, z).applyMatrix4(new T.Matrix4().fromArray(f.bone.packed, 16 * bone))
const hand = (f, i) => relative(f, 13 + i, i ? 0.214 : -0.214, 0.706, 0.099)
function scene(index = 0, yaw = 0) {
  const cues = [],
    steps = [],
    figures = new Map()
  const company = createCompany(
    T,
    {},
    { velvetNR: { value: null } },
    { value: null },
    new T.Scene(),
    figures,
    level,
    roomAt,
    null,
    (x, z) => steps.push([x, z]),
    null,
    null,
    (kind, p) => cues.push([kind, p.x, p.z]),
  )
  let frame = 0
  function advance(count, motion, me = origin, free = true, reduced = false) {
    while (count-- > 0) {
      frame++
      company.animate(
        me,
        roomAt(me.x, me.z),
        1 / 60,
        frame / 60,
        reduced,
        false,
        free,
        epoch + (frame * 1000) / 60,
        motion,
        me.yaw,
      )
    }
  }
  company.actor('bot', index).rotation.y = yaw
  advance(1)
  return { ...company, advance, f: figures.get('bot'), figures, steps, cues }
}

test('Each host returns a wave with the empty hand and keeps the role prop in the glove', () => {
  for (const i of [0, 1, 2, 3]) {
    const { advance, f, cues } = scene(i)
    const hold = i % 2 ? 0 : 1
    const signal = { id: 'wave', at: epoch }
    let high = 0,
      palm = 0
    for (let frame = 0; frame < 195; frame++) {
      advance(1, signal)
      high = Math.max(high, hand(f, 1 - hold).y)
      palm = Math.max(palm, f.body.material.uniforms.motion.value.w * (hold ? -1 : 1))
      assert.ok(hand(f, hold).distanceTo(relative(f, 15)) < 0.00001, 'unbroken grip')
      assert.ok(Array.from(f.bone.packed).every(Number.isFinite))
    }
    assert.equal(palm, 1, 'the empty glove opens')
    assert.equal(Math.abs(f.body.material.uniforms.motion.value.w), 0, 'both gloves relax')
    assert.ok(high > 1.56, 'raised above the shoulder')
    assert.ok(hand(f, 1 - hold).y < 1.1, 'settled at side')
    assert.deepEqual(cues, [['wave', 0, 0]])
  }
})

test('Only a single host in view responds. A raised glass draws a nod', () => {
  const { actor, cues, advance } = scene()
  actor('second', 1).position.set(0.64, 0, 0.32)
  actor('guest', 0, { id: 'guest', x: 0, z: 0.36, yaw: Math.PI })
  const event = { id: 'toast', at: epoch }
  advance(115, event)
  advance(155, event, { ...origin, yaw: -0.44 })
  assert.deepEqual(cues, [['nod', 0, 0]])
})

test('The turn out and back uses planted boots without changing the host’s destination', () => {
  const { advance, f, cues, steps } = scene(0, Math.PI)
  let yaw = Math.PI,
    overshoot = 0
  const signal = { id: 'bow', at: epoch }
  for (let frame = 0; frame < 240; frame++) {
    advance(1, signal)
    const heights = [7, 8].map((i) => relative(f, i, i === 7 ? -0.09 : 0.09, 0.094, 0).y)
    overshoot = Math.max(overshoot, Math.min(...heights) - 0.094)
    assert.ok(Math.abs(f.g.rotation.y - yaw) < 0.09, 'no instant spin')
    yaw = f.g.rotation.y
  }
  assert.ok(Math.cos(yaw) > 0.94)
  assert.ok(overshoot < 0.002, 'one heel stays planted')
  assert.ok(steps.length > 1 && steps.length <= 6, 'only the pivoting boots land')
  assert.deepEqual(cues, [['bow', 0, 0]])
  advance(300, null, { x: 0, z: 6, yaw: 0 })
  assert.ok(Math.cos(f.g.rotation.y - Math.PI) > 0.9999)
  assert.deepEqual(f.g.position.toArray(), [0, 0, 0])
})

test('A missed, hidden or stale signal cannot trigger after turning around or reopening the house', () => {
  const { advance, cues } = scene()
  let stamp = epoch
  function attempt({ me = origin, free = true, reduced = false, id = 'wave', delay = 0 }) {
    const signal = { id, at: stamp - delay }
    advance(1, signal, me, free, reduced)
    advance(179, signal)
    stamp += 3000
  }
  attempt({ me: { ...origin, yaw: Math.PI } })
  attempt({ me: { ...origin, z: 4.3 } })
  attempt({ free: false })
  attempt({ reduced: true })
  attempt({ delay: 2000 })
  attempt({ id: 'sip' })
  assert.deepEqual(cues, [])
  attempt({ id: 'nod' })
  assert.deepEqual(cues, [['nod', 0, 0]])
})

test('A glance does not turn the host, a steady approach does. Reduced motion restores the work pose', () => {
  const { advance, f, cues } = scene(1, Math.PI)
  advance(17)
  assert.equal(f.g.rotation.y, Math.PI)
  advance(18, null, { ...origin, yaw: Math.PI })
  assert.equal(f.g.rotation.y, Math.PI)
  advance(144)
  assert.ok(Math.cos(f.g.rotation.y) > 0.94)
  advance(8, null, origin, true, true)
  assert.equal(f.g.rotation.y, Math.PI)
  assert.deepEqual(cues, [])
})
