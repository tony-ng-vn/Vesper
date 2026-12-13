import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clear,
  roomAt,
  rooms,
  tables,
  table,
  tableArrival,
  sight,
  traversable,
  route,
  distance,
} from '../public/plan.js'
import { session, totals } from './swarm-journey.js'

test('every table and the gate have a clear arrival on the correct side of the wall', () => {
  for (const t of tables) {
    const p = tableArrival(t.id),
      r = roomAt(p.x, p.z)
    assert.equal(r?.id, t.room, t.id)
    assert.ok(clear(p.x, p.z, true), t.id)
    assert.ok(distance(p, t) > t.radius + 0.58 && distance(p, t) < t.radius + 3.3, t.id)
    assert.ok(sight(p, t, r), t.id)
    assert.ok(Math.abs(p.x - Math.sin(p.yaw) * distance(p, t) - t.x) < 1e-8, t.id)
    assert.ok(Math.abs(p.z - Math.cos(p.yaw) * distance(p, t) - t.z) < 1e-8, t.id)
  }
  for (const id of ['sow', 'tower']) {
    const t = table(id),
      arrival = tableArrival(id)
    assert.equal(
      clear(t.x, t.z + t.radius + 1.35),
      false,
      'the former Refectory landing is inside a bench',
    )
    assert.ok(arrival.z < 27.72)
  }
  assert.equal(tableArrival('not-a-station'), undefined)
})

test('short chords through a table or fountain and a clipped sofa corner fail even with two clear ends', () => {
  const segments = [
    [
      { x: -0.08, z: 2.919 },
      { x: 0.08, z: 2.919 },
    ],
    [
      { x: 5.77, z: 73.719 },
      { x: 5.93, z: 73.719 },
    ],
    [
      { x: 21.94, z: 1.95 },
      { x: 22.04, z: 2.07 },
    ],
  ]
  for (const [a, b] of segments) {
    assert.ok(distance(a, b) < 0.19)
    assert.ok(clear(a.x, a.z) && clear(b.x, b.z))
    assert.equal(clear((a.x + b.x) / 2, (a.z + b.z) / 2), false)
    assert.equal(traversable(a, b), false)
    assert.equal(traversable(b, a), false)
  }
  assert.ok(traversable({ x: -0.08, z: 2.921 }, { x: 0.08, z: 2.921 }))
  assert.ok(
    traversable({ x: 21.94, z: 1.94 }, { x: 22.06, z: 2.06 }),
    'touching a corner without entering',
  )
})

test('no tangent shortcut may enter the clearance circle at any station', () => {
  for (const t of tables) {
    let tested = 0
    for (let i = 0; i < 16; i++) {
      const dx = Math.cos((i * Math.PI) / 8),
        dz = Math.sin((i * Math.PI) / 8)
      const gap = t.radius + 0.58 - 0.00044
      const x = t.x + gap * dx,
        z = t.z + gap * dz
      const a = { x: x - dz * 0.075, z: z + dx * 0.075 },
        b = { x: x + dz * 0.075, z: z - dx * 0.075 }
      if (!clear(a.x, a.z, true) || !clear(b.x, b.z, true)) continue
      assert.equal(traversable(a, b, true), false, t.id)
      assert.equal(traversable(b, a, true), false, t.id)
      tested++
    }
    assert.ok(tested > 0, t.id)
  }
})

test('all four sides of every room agree on openings, exterior walls and the locked Reliquary', () => {
  for (const r of rooms)
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const neighbour = rooms.find((q) => q.u === r.u + dx && q.v === r.v + dz)
      const a = { x: r.x + 11.75 * dx, z: r.z + 11.75 * dz },
        b = { x: r.x + 12.25 * dx, z: r.z + 12.25 * dz }
      assert.equal(traversable(a, b, true), !!neighbour, r.id)
      assert.equal(traversable(a, b), !!neighbour && r.id !== 'vault' && neighbour.id !== 'vault', r.id)
      for (const v of [a, b]) {
        v.x += dz * 3
        v.z += dx * 3
      }
      assert.equal(traversable(a, b, true), false, 'wall at ' + r.id)
    }
})

test('nonfinite, nonnumeric and out-of-world coordinates cannot manufacture a route', () => {
  const start = { x: 0, z: 7.32 }
  for (const x of [NaN, Infinity, -Infinity, 1e24, undefined, null, '0']) {
    const bad = { x, z: 7.32 }
    assert.equal(clear(x, bad.z), false)
    assert.equal(traversable(start, bad), false)
    assert.equal(traversable(bad, start), false)
    assert.deepEqual(route(bad, start), [])
  }
  assert.deepEqual(route(start, table('crown'), Infinity), [])
  assert.deepEqual(route(start, { x: NaN, z: 7 }), [])
})

test('the two Refectory invitation reproductions reach the intended game and finish it', () => {
  for (const [index, id] of [
    [47, 'sow'],
    [53, 'tower'],
  ]) {
    const stats = totals()
    session(20261212, index, stats)
    assert.equal(stats.games[id], 1)
    assert.equal(stats.finishes.completed, 1)
  }
})

test('seeded guest journeys replay exact choices and payouts without depending on generated identifiers', () => {
  const run = () => {
    const stats = totals(),
      trace = []
    for (const i of [0, 1, 3, 11, 29, 52, 99, 199]) session(20261212, i, stats, (r) => trace.push(r))
    assert.equal(stats.sessions, 8)
    assert.equal(
      Object.values(stats.orders).reduce((a, b) => a + b, 0),
      8,
    )
    assert.equal(stats.used + stats.returned, 8)
    assert.equal(stats.championRewards, 20)
    for (const venue of ['bid', 'crown', 'stairs']) assert.ok(stats.seasonArrivals[venue], venue)
    assert.equal(stats.moves, stats.guestMoves + stats.houseMoves)
    assert.ok(stats.withdrawals && stats.expiredInvites && stats.rematches)
    return { stats, trace }
  }
  assert.deepEqual(run(), run())
})

test('Afterimage turns ten private hands but archives only the ten choices', () => {
  const stats = totals()
  session(20261212, 27, stats, () => {})
  assert.equal(stats.games.memory, 1)
  assert.equal(stats.flips, 10)
  assert.equal(stats.moves, 10)
  assert.equal(stats.guestMoves, 10)
})

test('a failed synthetic assertion returns the seed and restores the local clock and random source', () => {
  const original = Date.now,
    random = Math.random
  assert.throws(
    () =>
      session(22, 17, totals(), () => {
        throw Error('reproduction probe')
      }),
    (e) => {
      assert.equal(e.repro.seed, 22)
      assert.equal(e.repro.index, 17)
      assert.equal(e.repro.message, 'reproduction probe')
      assert.ok(e.repro.trail.length && e.repro.trail.length <= 14)
      assert.doesNotMatch(JSON.stringify(e.repro), /[0-9a-f]{8}-[0-9a-f]{4}-|[0-9a-f]{48}/)
      return true
    },
  )
  assert.equal(Date.now, original)
  assert.equal(Math.random, random)
})
