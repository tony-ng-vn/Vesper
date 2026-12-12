import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createCompany } from '../public/cast.js'
import { createHouseLife } from '../public/rituals.js'
import { placeById } from '../public/life.js'
import { me } from '../public/navigation.js'
import { roomAt, level } from '../public/plan.js'

function floor(count = 1) {
  const guests = new Map()
  const hits = []
  let ms = 0,
    frames = 0
  const cast = createCompany(
    T,
    {},
    { velvetNR: { value: null } },
    { value: null },
    new T.Scene(),
    guests,
    level,
    roomAt,
    placeById,
    (x, z) => hits.push({ x, z, ms }),
  )
  const eye = { x: 0, z: 7 }
  const room = roomAt(eye.x, eye.z)
  for (let i = 0; i < count; i++) {
    const id = 'walker-' + i
    cast.actor(id, 0, { id, color: 0, yaw: Math.PI, x: count - i, z: 5 })
  }
  const frame = ({ reduced = false, free = true, gap = 0 } = {}) => {
    ms += 1000 / 60 + gap
    cast.animate(eye, room, 1 / 60, ++frames / 60, reduced, false, free, ms)
  }
  frame()
  return { guests: [...guests.values()], hits, frame, eye }
}

test('guest shoes sound at a planted heel, never on idle updates, hiding or sitting', () => {
  const {
    guests: [f],
    hits,
    frame,
    eye,
  } = floor()
  const walk = (count, mode) => {
    for (let i = 0; i < count; i++) {
      f.person.z += 0.025
      frame(mode)
    }
  }
  for (let i = 0; i < 60; i++) frame()
  assert.equal(hits.length, 0)
  for (let i = 0; i < 160; i++) {
    const before = hits.length
    walk(1)
    if (hits.length === before) continue
    assert.ok(f.footStrike === 0 || f.footStrike === 1)
    const { x, z } = hits.at(-1)
    const foot = f.footStrike * 2
    const sole = f.shadow.material.uniforms.sole.value
    // yaw + pi faces positive Z. The visitor callback must receive
    // heel coordinates, not the centre or the last network waypoint.
    assert.ok(Math.abs(x - (f.g.position.x + sole.getComponent(foot) * f.g.scale.x)) < 0.001)
    assert.ok(Math.abs(z - (f.g.position.z + sole.getComponent(foot + 1) * f.g.scale.z)) < 0.001)
  }
  assert.ok(hits.length >= 3 && hits.length <= 9, String(hits.length))
  hits.length = 0
  f.person.z = 5
  frame()
  assert.equal(f.power, 0)
  assert.equal(f.raised, 0)
  walk(100, { reduced: true })
  walk(100, { free: false })
  f.person.z = 5
  frame({ gap: 600 })
  assert.equal(hits.length, 0)
  f.person.rest = 'crown-4'
  eye.z = 3
  for (let i = 0; i < 90; i++) frame()
  assert.equal(hits.length, 0)
})

test('a shared heel-strike frame picks the nearest guest regardless of actor order', () => {
  const { guests, hits, frame } = floor(4)
  for (let i = 0; i < 150; i++) {
    for (const f of guests) f.person.z += 0.025
    frame()
  }
  assert.ok(hits.length >= 3 && hits.length <= 9, String(hits.length))
  assert.ok(hits.every(({ x }) => Math.abs(x - 1) < 0.2))
})

test('only changes in the same room reach the mixer, nearest first under a 100-person burst', () => {
  const heard = []
  const own = 'self'
  const now = 100000
  const peers = createHouseLife({
    self: () => ({ id: own }),
    now: () => now,
    audio: () => ({ social: (kind, guest) => heard.push([kind, guest.x - me.x]) }),
  })
  const before = Array.from({ length: 100 }, (_, id) => ({ id, x: me.x + (100 - id) * 0.075, z: me.z }))
  before.push({ id: own, x: me.x, z: me.z }, { id: 'far', x: me.x, z: me.z + 6 })
  const after = before.map((g) => ({ ...g, motion: { id: 'clap', at: now } }))
  peers.peers([], after)
  peers.peers(after, after)
  assert.equal(heard.length, 0)
  peers.peers(before, after)
  assert.equal(heard.length, 100)
  assert.deepEqual(heard[0], ['clap', 0.075])
  assert.ok(heard.every(([, x], i) => !i || x > heard[i - 1][1]))
})
