// Run STUDIO=/path/to/mesh-cache node tests/furnish-bake.js immediately
// after the geometry, ambient and light steps documented in docs/ROOMS.md.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import {
  room,
  clear,
  roomAt,
  rooms,
  level,
  tables,
  residents,
  route,
  traversable,
} from '../public/plan.js'
import { Box3, Triangle, Vector3 } from 'three'
import { supportFailures } from './furnish-support.js'
import { strolls } from '../public/cast.js'
// Check whether a 52 cm wide body clears furniture along each fixed lane.
// Measure a swept box aligned to the actual path, not a set of isolated
// samples that can overlook a thin baluster. Feet clear the floor by 9 cm.
const bodies = [
  ...residents.map(({ name, x, z }) => [name, x, z, x, z]),
  ...strolls.map(([x, z, u, v], i) => ['Walker ' + (i + 1), x, z, u, v]),
]
function blockedLanes(r, f) {
  const problems = []
  for (const [name, x, z, u, v] of bodies) {
    const radius = 0.26
    if (
      Math.max(x, u) < r.x - 12 - radius ||
      Math.min(x, u) > r.x + 12 + radius ||
      Math.max(z, v) < r.z - 12 - radius ||
      Math.min(z, v) > r.z + 12 + radius
    )
      continue
    const start = level(x, z),
      end = level(u, v)
    const floor = start - (r.v <= -2 ? -3.6 : 0)
    if (end !== start) throw new Error('Height change needs a sloped path check for ' + name)
    const length = Math.hypot(u - x, v - z),
      dx = length ? (u - x) / length : 1,
      dz = length ? (v - z) / length : 0
    const bounds = new Box3(
      new Vector3(-radius, floor + 0.09, -radius),
      new Vector3(length + radius, floor + 1.86, radius),
    )
    const tri = new Triangle()
    function vertex(p, i) {
      const X = f[i] + r.x - x,
        Z = f[i + 2] + r.z - z
      p.set(X * dx + Z * dz, f[i + 1], Z * dx - X * dz)
    }
    for (let i = 0; i < f.length; i += 9) {
      if (
        Math.min(f[i + 1], f[i + 4], f[i + 7]) > bounds.max.y ||
        Math.max(f[i + 1], f[i + 4], f[i + 7]) < bounds.min.y
      )
        continue
      vertex(tri.a, i)
      vertex(tri.b, i + 3)
      vertex(tri.c, i + 6)
      if (bounds.intersectsTriangle(tri)) {
        problems.push({ name, blocker: [f[i], f[i + 1], f[i + 2]].map((v) => v.toFixed(2)) })
        break
      }
    }
  }
  return problems
}
function reachable(targets) {
  const bad = []
  for (const [name, x, z, u, v] of bodies) {
    if (!targets.includes(roomAt(x, z))) continue
    if (!clear(x, z, true) || !traversable({ x, z }, { x: u, z: v }, true))
      bad.push({ name, reason: 'clearance' })
    if (x === u && z === v && !route({ x: 0, z: 7.32 }, { x, z }, 1.5, true).length)
      bad.push({ name, reason: 'approach' })
  }
  return bad
}

const dir = resolve(process.env.STUDIO || 'captures/furnish', 'geometry')
const mats = resolve(process.env.MATERIALS || 'public/materials')
const heights = [1.781, 1.81, 1.839]
// Intersect the opaque triangles with horizontal planes at camera height,
// plus the raised Arena dais and the slope of each stair. Sample every
// 8 cm along these intersections, including the faces of broad panels.
function contacts(r, f, eye, lift = 0, slope = 0) {
  const hits = new Set()
  const floor = r.v <= -2 ? -3.6 : 0
  const signed = (i) => f[i + 1] - eye - lift - f[i + 2] * slope
  for (let i = 0; i < f.length; i += 9) {
    const below = signed(i) < 0
    if (below === signed(i + 3) < 0 && below === signed(i + 6) < 0) continue
    let a, b
    for (let k = 0; k < 9; k += 3) {
      const u = i + k,
        v = i + ((k + 3) % 9),
        p = signed(u),
        q = signed(v)
      if (p < 0 === q < 0) continue
      const t = p / (p - q)
      const x = f[u] + (f[v] - f[u]) * t,
        z = f[u + 2] + (f[v + 2] - f[u + 2]) * t
      if (!a) a = [x, z]
      else b = [x, z]
    }
    if (!a || !b) continue
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.08))
    for (let p = 0; p <= n; p++) {
      const x = a[0] + ((b[0] - a[0]) * p) / n,
        z = a[1] + ((b[1] - a[1]) * p) / n
      const X = x + r.x,
        Z = z + r.z
      if (roomAt(X, Z) !== r) continue
      const actual = level(X, Z) - floor + (r.id === 'arena' && Math.hypot(x, z) < 4 ? 0.1 : 0)
      if (Math.abs(actual - lift - slope * z) > 0.0001) continue
      if (clear(X, Z, true)) hits.add(x.toFixed(2) + ',' + z.toFixed(2))
    }
  }
  return [...hits]
}
const selected = process.argv.slice(2)
const targets = selected.length ? selected.map(room) : rooms
assert.ok(targets.every(Boolean), 'Unrecognized room in the requested audit')
const bad = reachable(targets)
let totalCorners = 0,
  totalTriangles = 0,
  totalTables = 0
function checkImage(name, pixels) {
  const bytes = readFileSync(resolve(mats, name))
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a', name)
  assert.equal(bytes.readUInt32BE(16), pixels, name)
  assert.equal(bytes.readUInt32BE(20), pixels, name)
  assert.equal(bytes.toString('ascii', bytes.length - 8, bytes.length - 4), 'IEND', name)
}
for (const r of targets) {
  const id = r.id
  const triangles = readFileSync(resolve(dir, id + '.bin'))
  const f = new Float32Array(triangles.buffer, triangles.byteOffset, triangles.byteLength / 4)
  assert.equal(f.length % 9, 0)
  assert.ok(f.length > 0, id + ' is missing its opaque meshes')
  const blocked = blockedLanes(r, f)
  if (blocked.length) bad.push({ id, blocked })
  assert.ok(f.every(Number.isFinite), id + ' has a non-finite position')
  const vertices = readFileSync(resolve(dir, id + '.corners'))
  const groups = []
  let offset = 0,
    count = 0
  while (offset < vertices.length) {
    const length = vertices.readUInt32LE(offset)
    groups.push(new Float32Array(vertices.buffer, vertices.byteOffset + offset + 4, length * 3))
    offset += 4 + length * 24
    count += length
  }
  assert.equal(offset, vertices.length)
  const layout = JSON.parse(readFileSync(resolve(dir, id + '.tables.json')))
  const current = tables.filter((t) => t.room === id)
  assert.deepEqual(Object.keys(layout).sort(), current.map((t) => t.id).sort(), id + ' table registry')
  for (const table of current) bad.push(...supportFailures(table, r, groups, f, layout))
  totalTables += current.length
  totalCorners += count
  totalTriangles += f.length / 9
  const width = ['orangery', 'promenade'].includes(id) ? 768 : id === 'arena' ? 512 : 320
  checkImage(id + '-bake.png', width)
  if (id === 'arena') checkImage('felt.png', 640)
  const ao = readFileSync(resolve(mats, id + '.ao'))
  if (ao.length !== count) bad.push({ id, mask: ao.length, needed: count })
  assert.ok(ao.some((x) => x < 128) && ao.some((x) => x > 128), id + ' empty ambient mask')
  const surfaces = [[0, 0]]
  if (id === 'arena') surfaces.push([0.1, 0])
  if (r.v === -2) surfaces.push([-1.2, 0.4])
  const found = new Set(
    heights.flatMap((h) => surfaces.flatMap(([lift, slope]) => contacts(r, f, h, lift, slope))),
  )
  console.log(
    id,
    count,
    'corners',
    f.length / 9,
    'triangles including chairs,',
    found.size,
    'clearance conflicts',
  )
  if (found.size > 0) bad.push({ id, count: found.size, examples: [...found].slice(0, 15) })
}
assert.deepEqual(bad, [])
console.log(
  'PASS',
  targets.length,
  'rooms,',
  totalTables,
  'tables,',
  totalCorners,
  'static corners,',
  totalTriangles,
  'triangles',
)
if (targets.length === rooms.length)
  console.log('PASS', residents.length, 'resident approaches and', strolls.length, 'walking lanes')
