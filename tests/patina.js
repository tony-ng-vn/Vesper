// Run against the delivered WebP bytes, independent of renderer and GPU.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadImage, createCanvas } from '@napi-rs/canvas'
import { roomAt, rooms, tables, traversable } from '../public/plan.js'
import { traffic } from '../studio/patina.js'

const folder = resolve(process.argv[2] || 'public/materials/wear')
const maps = new Map(),
  digests = new Set()
const size = 512,
  ctx = createCanvas(size, size).getContext('2d')
let total = 0

assert.deepEqual(
  readdirSync(folder)
    .filter((f) => f.endsWith('.webp'))
    .sort(),
  rooms.map((r) => r.id + '.webp').sort(),
)
for (const { id } of rooms) {
  const content = readFileSync(resolve(folder, id + '.webp'))
  total += content.length
  digests.add(createHash('sha256').update(content).digest('hex'))
  const image = await loadImage(content)
  assert.equal(image.width, size, id)
  assert.equal(image.height, size, id)
  ctx.clearRect(0, 0, size, size)
  ctx.drawImage(image, 0, 0)
  const { data } = ctx.getImageData(0, 0, size, size)
  const red = new Uint8Array(size * size)
  let low = 255,
    high = 0,
    gray = true
  for (let i = 0; i < red.length; i++) {
    const j = 4 * i
    red[i] = data[j]
    // WebP decoding may round neutral luminance to adjacent RGB values.
    if (Math.abs(red[i] - data[j + 1]) > 1 || Math.abs(red[i] - data[j + 2]) > 1 || data[j + 3] !== 255)
      gray = false
    low = Math.min(low, red[i])
    high = Math.max(high, red[i])
  }
  assert(gray, id + ' should be an opaque scalar texture')
  assert(low <= 2 && high >= 244, id + ' missing full wear range')
  maps.set(id, red)
}
assert.equal(digests.size, rooms.length, 'Duplicate wear texture')
assert(total <= 1_200_000, 'Excess texture download')

const pixel = (x) => Math.max(0, Math.min(size - 1, Math.floor(((x + 12) * size) / 24)))
const at = (id, x, z) => maps.get(id)[pixel(z) * size + pixel(x)] / 255
const routes = {}
let links = 0,
  stops = 0,
  worstSeam = 0,
  chairCount = 0,
  seatCount = 0,
  range = Infinity,
  metres = 0,
  travel = 0
for (const r of rooms) {
  const { id, doors, seats, tracks } = traffic(r)
  const gates = doors.length
  links += gates
  seatCount += seats.length
  // Compare the entire shared edge, including both ends of the sill.
  for (const [x, z] of doors) {
    const other = roomAt(r.x + 2 * x, r.z + 2 * z)
    assert(other, id + ' unpaired door')
    assert(at(id, x, z) > 0.91, id + ' door is on wrong side')
    for (let i = 0; i < size; i++) {
      const d = ((i + 0.5) * 24) / size - 12
      const offsetX = x ? 0 : d,
        offsetZ = z ? 0 : d
      const a = at(id, x + offsetX, z + offsetZ),
        b = at(other.id, -x + offsetX, -z + offsetZ)
      worstSeam = Math.max(worstSeam, Math.abs(a - b))
    }
  }
  // Verify every table including the off-axis ones to catch a UV inversion.
  for (const t of tables.filter((t) => t.room === id))
    assert(at(id, t.x - r.x, t.z - r.z) < 0.06, id + ' path under ' + t.id)
  const kinds = Object.groupBy(tracks, (t) => t.kind)
  assert.equal(kinds.cross?.length || 0, gates * (gates - 1), id + ' doorway coverage')
  assert.equal(kinds.table?.length || 0, gates * r.games.length, id + ' missing game')
  assert.equal(kinds.seat?.length || 0, gates * seats.length, id + ' missing seat')
  let distance = 0,
    polish = 0
  for (const { points, kind } of tracks) {
    if (points.every(([x, z]) => x === points[0][0] && z === points[0][1])) stops++
    routes[kind] = (routes[kind] || 0) + 1
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i]
      assert(
        traversable({ x: x + r.x, z: z + r.z }, { x: u + r.x, z: v + r.z }, true),
        id + ' invalid walk',
      )
      const length = Math.hypot(u - x, v - z)
      const n = Math.ceil(length / 0.18)
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n
        polish += (at(id, x + (u - x) * t, z + (v - z) * t) * length) / n
      }
      distance += length
    }
  }
  assert(distance > 0, id + ' no routes')
  range = Math.min(range, polish / distance)
  travel += polish
  metres += distance
  // Chair marks remain visible even inside the pedestrian collision buffer.
  let marks = 0,
    samples = 0
  for (const s of seats.filter((q) => q.kind === 'chair' || q.kind === 'stool')) {
    chairCount++
    const [x, z] = s.p,
      c = Math.cos(s.yaw),
      b = Math.sin(s.yaw)
    for (const side of [-1, 1])
      for (const back of [-1, 1]) {
        const u = side * 0.307 * s.scale,
          v = back * 0.295 * s.scale + 0.04
        marks += at(id, x + u * c + v * b, z - u * b + v * c)
        samples++
      }
  }
  if (samples) assert(marks / samples > 0.2, id + ' missing scuff exposure')
}
assert(worstSeam < 0.06, 'Mismatched threshold')
assert(range > 0.35, 'Insufficient traffic contrast')
console.log({
  rooms: rooms.length,
  bytes: total,
  links: links / 2,
  games: tables.filter((t) => t.id !== 'seal').length,
  stations: tables.length,
  seatCount,
  chairCount,
  stops,
  routes,
  metres: Math.round(metres),
  meanPath: travel / metres,
  minPath: range,
  worstSeam,
})
