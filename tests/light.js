// Compare production geometry, the optional RGB field and the scalar
// fallback. At release, run with STUDIO set to an extracted production room
// directory. Even without the studio cache, check every live receiver count.
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { litMeshes } from '../studio/lit-meshes.js'
import { rooms } from '../public/plan.js'
const root = 'public/materials',
  home = process.env.STUDIO
const report = [],
  counts = new Map()
const vista = gunzipSync(readFileSync(join(root, 'vistas.vst')))
assert.equal(vista.toString('ascii', 0, 4), 'VST1')
let offset = 4
while (offset < vista.length) {
  const size = vista[offset++],
    faces = vista.readUInt32LE(offset)
  offset += 4
  const id = vista.toString('ascii', offset, offset + size)
  offset += size + faces * 21
  assert.ok(!counts.has(id) && faces > 200 && faces < 48000)
  counts.set(id, faces)
}
assert.equal(offset, vista.length)
assert.equal(counts.size, rooms.length)
let bytes = 0,
  total = 0
for (const room of rooms) {
  const { id } = room
  const mono = readFileSync(join(root, id + '.ao'))
  const file = readFileSync(join(root, 'bounce', id + '.vgi'))
  const rgb = gunzipSync(file)
  const count = rgb.readUInt32LE(4)
  assert.equal(rgb.toString('ascii', 0, 4), 'VGI1')
  // A pair of identically stale bakes can agree with each other but fail
  // both branches of illuminate(). Use the actual room and table models.
  const receivers = litMeshes(room).reduce(
    (sum, mesh) => sum + (mesh.userData.chairs ? 0 : mesh.geometry.attributes.position.count),
    0,
  )
  assert.equal(count, receivers, id + ': regenerate lighting for the current room mesh')
  assert.equal(mono.length, count, id + ': scalar fallback is stale')
  assert.equal(rgb.length, 3 * count + 8)
  assert.ok(counts.has(id))
  let lo = 255,
    hi = 0,
    tinted = 0
  for (let k = 8; k < rgb.length; k += 3) {
    lo = Math.min(lo, rgb[k])
    hi = Math.max(hi, rgb[k])
    if (rgb[k] !== rgb[k + 1] || rgb[k] !== rgb[k + 2]) tinted++
  }
  assert.ok(lo < 128 && hi > 128 && tinted / count > 0.3)
  const row = {
    id,
    vertices: count,
    compressed: file.length,
    distantFaces: counts.get(id),
    rgbHash: createHash('sha256').update(file).digest('hex'),
  }
  if (home) {
    const data = (type) => readFileSync(join(home, 'geometry', id + '.' + type))
    const corner = data('corners'),
      tri = data('bin'),
      finish = data('surfaces')
    let seen = 0,
      i = 0
    while (i < corner.length) {
      const n = corner.readUInt32LE(i)
      i += 4 + n * 24
      seen += n
    }
    assert.equal(i, corner.length)
    assert.equal(seen, count, id + ': geometry changed')
    assert.equal(tri.length / 36, finish.length / 4)
    row.triangles = tri.length / 36
    row.surfaceHash = createHash('sha256').update(tri).update(finish).update(corner).digest('hex')
  }
  bytes += file.length
  total += count
  report.push(row)
}
const stats = {
  rooms: report.length,
  vertices: total,
  compressed: bytes,
  vistas: readFileSync(join(root, 'vistas.vst')).length,
}
console.log('Verified room irradiance, fallback and distant geometry', stats)
if (process.env.LIGHT_REPORT)
  writeFileSync(process.env.LIGHT_REPORT, JSON.stringify({ stats, report }, null, 2) + '\n')
