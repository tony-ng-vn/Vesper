// Deterministic renderer stress fixture only. No sockets or live guests.
import * as T from 'three'
import { strict as assert } from 'node:assert'
import { createCompany, strolls } from '../public/cast.js'
import { placeById, seatsAt } from '../public/life.js'
import {
  clear,
  distance,
  level,
  residents,
  roomAt,
  rooms,
  tableArrival,
  tables,
} from '../public/plan.js'

function roster(count, packed) {
  let seed = 20261212
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const people = []
  function guest(x, z, yaw, rest = null) {
    const n = people.length
    people.push({
      id: 'probe-' + n,
      x,
      z,
      yaw,
      color: n % 8,
      rest,
      holding: n % 12 === 0 ? 'tea' : null,
    })
  }
  const areas = packed ? rooms.slice(0, 1) : rooms
  const furniture = tables.filter((t) => !packed || t.room === 'arena')
  for (const t of furniture) {
    const point = tableArrival(t.id)
    for (const chair of seatsAt(t.id)) {
      if (people.length >= count) return people
      guest(point.x, point.z, chair.yaw, chair.id)
    }
  }
  const byRoom = new Map(areas.map((r) => [r, []]))
  for (let i = 0; i < 100000 && people.length < count; i++) {
    const r = areas[people.length % areas.length],
      x = r.x + (rand() - 0.5) * 20,
      z = r.z + (rand() - 0.5) * 20
    if (!clear(x, z, true)) continue
    const p = { x, z }
    if (
      !packed &&
      (byRoom.get(r).some((q) => distance(p, q) < 0.96) || residents.some((q) => distance(p, q) < 0.96))
    )
      continue
    if (furniture.some((t) => distance(t, p) < t.radius + 1.28)) continue
    byRoom.get(r).push(p)
    guest(x, z, rand() * Math.PI * 2)
  }
  assert.equal(people.length, count)
  return people
}

function run(packed) {
  const people = roster(1000, packed),
    room = roomAt(0, 0),
    eye = { x: 0, z: 7.32 }
  const figures = new Map(),
    cast = new T.Scene()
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
  )
  const start = performance.now()
  for (const [i, p] of residents.entries()) {
    const g = company.actor(p.id, i)
    g.position.set(p.x, level(p.x, p.z), p.z)
    g.rotation.y = p.yaw
  }
  for (const [i, lane] of strolls.entries()) company.actor('lane-' + i, i + 1, null, lane)
  for (const p of people) company.actor(p.id, p.color, p)
  const setup = performance.now() - start
  const frames = packed ? 96 : 180
  let cpu = 0,
    measure = 0
  const times = []
  for (let i = 0; i < frames + 24; i++) {
    const t = i / 30
    // Slowly turning heads plus walking packets. Keep seat pivots authoritative.
    if (i % 4 === 0)
      for (let n = 0; n < people.length; n += 4) {
        const p = people[n]
        p.yaw += 0.09
        if (!p.rest) p.x += 0.05 * Math.sin(t * 3 + n)
      }
    if (i === 24) measure = process.cpuUsage()
    const before = performance.now()
    company.animate(eye, room, 1 / 30, t, false, false, true, 1700000000000 + t * 1000)
    if (i >= 24) times.push(performance.now() - before)
  }
  const usage = process.cpuUsage(measure)
  cpu = (usage.user + usage.system) / 1000 / frames
  times.sort((a, b) => a - b)
  const active = [...figures.values()].filter((f) => f.g.visible)
  const visitors = active.filter((f) => f.lane).length
  const seated = active.filter((f) => f.peer?.sit === 1).length
  const guests = active.filter((f) => f.guest)
  for (const f of active) assert.ok(f.bone.packed.every(Number.isFinite))
  const triangles = guests.reduce((n, f) => n + f.body.geometry.index.count / 3 + 2, 0)
  const shadows = cast.children.filter((o) => o.isInstancedMesh)
  assert.equal(shadows.length, 1)
  assert.equal(shadows[0].count, guests.length)
  // Outside the timed section, make sure a crowded room never routes
  // the host's greeting to a guest, visitor or another host behind them.
  const at = 1700000010000
  for (let frame = 0; frame < 8; frame++) {
    company.animate(
      { x: -3.13, z: 2.45 },
      room,
      0.1,
      10 + frame * 0.1,
      false,
      false,
      true,
      at + frame * 100,
      { id: 'wave', at },
      0.625,
    )
  }
  assert.deepEqual([...figures].filter(([, f]) => f.answer?.wave > 0).map(([id]) => id), ['bot0'])
  for (const [id, f] of figures) company.remove(id, f)
  assert.equal(cast.children.length, 0)
  assert.equal(figures.size, 0)
  return {
    seed: 20261212,
    placement: packed ? 'stacked' : 'distributed',
    peers: people.length,
    active: guests.length,
    visitors,
    seated,
    triangles,
    frames,
    setup: Math.round(setup),
    cpu: +cpu.toFixed(3),
    p50: +times[frames / 2].toFixed(3),
    p95: +times[Math.floor(frames * 0.95)].toFixed(3),
  }
}
for (const packed of [false, true]) console.log(JSON.stringify(run(packed)))
