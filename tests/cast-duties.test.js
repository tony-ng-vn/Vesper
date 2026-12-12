import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createCompany } from '../public/cast.js'
import { placeById } from '../public/life.js'
import { level, residents, roomAt } from '../public/plan.js'

// Fixed house minute, with the host and camera both at their real level.
const minute = Date.UTC(2026, 11, 12, 19, 37)
const point = (f, bone, x = 0, y = 0, z = 0) =>
  new T.Vector3(x, y, z).applyMatrix4(new T.Matrix4().fromArray(f.bone.packed, 16 * bone))
const hand = (f, i) => point(f, 13 + i, i ? 0.214 : -0.214, 0.706, 0.099)
function scene(index, at) {
  const r = residents[index]
  const figures = new Map()
  const cues = []
  let wall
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
    null,
    null,
    null,
    (kind) => cues.push(kind),
    (now) => {
      wall = now
      return { hour: 0.846, hand: 3.875 }
    },
  )
  const actor = company.actor(r.id, index)
  actor.position.set(r.x, level(r.x, r.z), r.z)
  actor.rotation.y = r.yaw
  const eye = { x: r.x + Math.sin(r.yaw) * 1.6, z: r.z + Math.cos(r.yaw) * 1.6, yaw: r.yaw }
  let tick = 0
  const time = () => minute + at * 1000 + (tick * 1000) / 60
  function advance(n, me = eye, reduced = false, signal) {
    while (n-- > 0) {
      tick++
      company.animate(
        me,
        roomAt(me.x, me.z),
        1 / 60,
        tick / 60,
        reduced,
        false,
        true,
        time(),
        signal,
        me.yaw,
      )
    }
  }
  return { ...company, f: figures.get(r.id), advance, eye, time, wall: () => wall, cues }
}

test('A timed job uses both hands, leaves the boots planted and keeps the carried prop attached', () => {
  // Begin four seconds before each resident's cue.
  for (const [cut, at] of [0, 23.35, 35, 47].entries()) {
    const { advance, f, cues } = scene(cut, at)
    advance(210)
    const roots = f.g.position.clone()
    const hold = 1 - (cut % 2)
    let last,
      contact = 0,
      touched = false
    for (let i = 0; i < 440; i++) {
      advance(1)
      const glove = hand(f, 1 - hold)
      assert.ok(hand(f, hold).distanceTo(point(f, 15)) < 1e-5)
      assert.ok(f.bone.packed.every(Number.isFinite))
      if (last) assert.ok(last.distanceTo(glove) < 0.05, 'continuous reach')
      last = glove
      if (f.duty?.reach === 1) {
        const { x, y, z } = f.duty
        assert.ok(glove.distanceTo(point(f, 15, x, y, z)) < 1e-5)
        assert.ok(glove.z > 0.17, 'spare glove clears the coat')
        contact++
      }
      if (f.duty?.focus === 1) touched = true
    }
    assert.ok(contact > 110)
    assert.ok(last.y < 1.05)
    assert.deepEqual(f.g.position, roots)
    assert.deepEqual(cues, [])
    if (cut === 1) assert.ok(touched, 'the keeper checks the north dial')
    if (cut === 3) assert.equal(f.body.material.uniforms.motion.value.z, Math.PI, 'page settled')
  }
})

test('The watch uses the house epoch, regardless of elapsed session time. Reduced motion holds still', () => {
  const { f, advance, time, wall, cues } = scene(1, 23.35)
  advance(394)
  assert.ok(f.duty.reach > 0.99)
  assert.equal(wall(), time())
  const motion = f.body.material.uniforms.motion.value
  assert.equal(motion.x, 3.875)
  assert.equal(motion.z, 0.846)
  const seconds = Math.trunc(time() / 1000) % 60
  assert.ok(Math.abs((motion.y * 30) / Math.PI + seconds + 1) < 1e-5)
  advance(1, undefined, true)
  const saved = f.bone.packed.slice(),
    dial = motion.clone()
  advance(160, undefined, true, { id: 'wave', at: time() })
  assert.deepEqual(f.bone.packed, saved)
  assert.deepEqual(motion, dial)
  assert.equal(f.duty, null)
  assert.deepEqual(cues, [])
})

test('A valid wave interrupts work, keeps the glove on the book and settles the leaf', () => {
  const { f, advance, time, cues } = scene(3, 47)
  advance(395)
  assert.ok(f.duty.reach === 1)
  const signal = { id: 'wave', at: time() }
  let high = 0
  for (let i = 0; i < 180; i++) {
    advance(1, undefined, false, signal)
    high = Math.max(high, hand(f, 1).y)
    assert.ok(hand(f, 0).distanceTo(point(f, 15)) < 1e-5)
  }
  assert.ok(high > 1.6)
  assert.ok([0, Math.PI].includes(f.page))
  assert.deepEqual(cues, ['wave'])
})

test('Only a recent exchange and a real departure elicit one hand-over-heart welcome back', () => {
  const { f, advance, greet, cues } = scene(0, 0)
  const away = { x: 0, z: 7.32, yaw: 0 }
  function revisit() {
    advance(310, away)
    advance(82)
  }
  advance(140)
  revisit()
  assert.ok(!f.duty?.salute, 'no previous exchange')
  greet('bot0')
  advance(149)
  revisit()
  assert.ok(f.duty?.salute && hand(f, 0).y > 1.24)
  assert.ok(!f.recent)
  revisit()
  assert.ok(!f.duty?.salute, 'memory already consumed')
  greet('bot0')
  advance(1)
  // A suspended tab can resume minutes later.
  f.recent.at -= 121000
  revisit()
  assert.ok(!f.duty?.salute, 'stale exchange')
  assert.deepEqual(cues, [])
})

test('A newly taken chair draws a glance. Existing seated guests and practice partners do not', () => {
  const { f, actor, advance, cues } = scene(0, 7)
  const seat = placeById('crown-5')
  const me = { x: -3.17, z: 3.4, yaw: Math.PI }
  const p = { id: 'visitor', x: seat.x - 0.4, z: seat.z - 0.45, yaw: seat.yaw, rest: null }
  actor('visitor', 5, p)
  actor('late', 2, { ...p, id: 'late', rest: 'crown-6' })
  const partner = { ...p, id: 'practice', residentIndex: 3 }
  actor('practice', 3, partner)
  advance(10, me)
  partner.rest = seat.id
  advance(45, me)
  assert.ok(!f.duty?.focus)
  partner.rest = null
  p.rest = seat.id
  advance(57, me)
  assert.ok(f.duty?.focus === 1)
  assert.ok(f.duty.seat > 1)
  advance(136, me)
  assert.ok(!f.duty?.focus)
  assert.deepEqual(cues, [])
})
