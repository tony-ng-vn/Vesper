// Offline tests for the C++ path solver. Requires the studio dependencies in
// docs/TRANSPORT.md. Pass --catalogue to check a complete dual-pass export.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'
import { rooms } from '../public/plan.js'

const solver = 'studio/transport.py'
const python = process.env.PYTHON || 'python'
const sha = (b) => createHash('sha256').update(b).digest('hex')
function decoded(file, count) {
  const bytes = gunzipSync(readFileSync(file))
  assert.equal(bytes.toString('ascii', 0, 4), 'VGI1')
  assert.equal(bytes.readUInt32LE(4), count)
  assert.equal(bytes.length, count * 3 + 8)
  return bytes
}

function studioRun(studio, args, expected = 0, destination = 'transport') {
  const result = spawnSync(python, [solver, ...args], {
    env: {
      ...process.env,
      STUDIO: studio,
      BOUNCE_IN: join(studio, 'bounce'),
      TRANSPORT_OUT: join(studio, destination),
      OPENBLAS_NUM_THREADS: '1',
      OMP_NUM_THREADS: '1',
    },
    encoding: 'utf8',
    timeout: 50000,
  })
  if (result.error) throw result.error
  assert.equal(result.status, expected, result.stderr || result.stdout)
  return result.stderr
}
const readStats = (out, name) => JSON.parse(readFileSync(join(out, 'reports', name + '.json')))
const vgi = (dir, name) => join(dir, 'bounce', name + '.vgi')

function fixture(root, name, build) {
  const xyz = []
  const finish = []
  const quad = (o, u, v, rgb) => {
    const shift = (s, t) => o.map((x, i) => x + u[i] * s + v[i] * t)
    xyz.push(...o, ...shift(1, 0), ...shift(0, 1), ...shift(0, 1), ...shift(1, 0), ...shift(1, 1))
    finish.push(...rgb, ...rgb)
  }
  build(quad)
  const path = join(root, 'geometry', name)
  writeFileSync(path + '.bin', Buffer.from(new Float32Array(xyz).buffer))
  writeFileSync(path + '.surfaces', Buffer.from(finish))
  // Duplicate positions with equal normals must receive identical light.
  // A hard split normal facing down must still have an independent path.
  const corners = Buffer.alloc(4 + 3 * 24)
  corners.writeUInt32LE(3)
  for (let i = 0; i < 3; i++) corners.writeFloatLE(i === 1 ? -1 : 1, 4 + 36 + 12 * i + 4)
  writeFileSync(path + '.corners', corners)
  const bytes = Buffer.alloc(8 + 9, 70)
  bytes.write('VGI1')
  bytes.writeUInt32LE(3, 4)
  writeFileSync(vgi(root, name), gzipSync(bytes))
}

function verifyKernel() {
  const root = mkdtempSync(join(tmpdir(), 'vesper-transport-'))
  const out = join(root, 'transport')
  try {
    for (const child of ['geometry', 'bounce']) mkdirSync(join(root, child))
    const slab = (y, colour, quad) => quad([-120, y, -120], [240, 0, 0], [0, 0, 240], colour)
    const white = [255, 255, 255, 3]
    const red = [128, 64, 0, 0]
    fixture(root, 'reflect', (q) => {
      slab(0.12, red, q)
      slab(0, white, q)
    })
    fixture(root, 'black', (q) => {
      slab(0.12, [0, 0, 0, 0], q)
      slab(0, white, q)
    })
    fixture(root, 'direct', (q) => {
      slab(0.12, white, q)
      slab(0, white, q)
    })
    fixture(root, 'chamber', (q) => {
      const matte = [180, 180, 180, 0]
      for (const x of [-12, 12]) {
        q([x, 0, -12], [0, 11, 0], [0, 0, 24], matte)
        q([-12, 0, x], [0, 11, 0], [24, 0, 0], matte)
      }
      for (const y of [0, 11]) q([-12, y, -12], [24, 0, 0], [0, 0, 24], matte)
    })
    fixture(root, 'sealed', (q) => {
      // All sampled key positions are outside this closed, reflective box.
      // Bounces and shadow rays still run but no key can reach a receiver.
      const matte = [180, 180, 180, 0]
      for (const x of [-0.5, 0.5]) {
        q([x, 0, -0.5], [0, 0.5, 0], [0, 0, 1], matte)
        q([-0.5, 0, x], [0, 0.5, 0], [1, 0, 0], matte)
      }
      for (const y of [0, 0.5]) q([-0.5, y, -0.5], [1, 0, 0], [0, 0, 1], matte)
    })
    studioRun(root, ['--samples', '192'])
    for (const key of ['direct', 'black', 'sealed']) {
      assert.deepEqual(readFileSync(vgi(out, key)), readFileSync(vgi(root, key)))
      assert.equal(readStats(out, key).changed, 0)
    }
    assert.ok(readStats(out, 'sealed').queries[4] > 0)
    const info = readStats(out, 'reflect')
    assert.deepEqual(sceneDigest(root, 'reflect'), { n: 3, digest: info.scene })
    assert.equal(info.unique, 2)
    assert.equal(info.corners, 3)
    assert.equal(info.changed, 2)
    // Both x/z planes fill the hemisphere. One of the two directions escapes,
    // so the average of the unique receiver energies is one half of 2.55*rho.
    for (let i = 0; i < 3; i++) {
      const target = 2.55 * (red[i] / 255) ** 2 * 0.5
      assert.ok(Math.abs(info.energy[0][i] - target) < 0.00001, 'incorrect diffuse transfer')
    }
    assert.deepEqual(info.energy.slice(1), [
      [0, 0, 0],
      [0, 0, 0],
    ])
    const rgb = decoded(vgi(out, 'reflect'), 3).subarray(8)
    assert.deepEqual(rgb.subarray(0, 3), rgb.subarray(6))
    assert.deepEqual([...rgb.subarray(3, 6)], [70, 70, 70])
    assert.ok(rgb[0] > rgb[1] && rgb[1] > 70 && rgb[2] === 70)
    const chamber = readStats(out, 'chamber')
    assert.ok(chamber.queries[4] > 0, 'no visibility rays')
    for (let c = 0; c < 3; c++) {
      const [a, b, d] = chamber.energy.map((x) => x[c])
      assert.ok(a > b && b > d && d > 0, 'bounce energy must decay in the matte chamber')
    }
    const expected = readFileSync(vgi(out, 'chamber'))
    const base = readFileSync(vgi(root, 'chamber'))
    studioRun(root, ['--mix-only', '--gain', '0'])
    assert.deepEqual(readFileSync(vgi(out, 'chamber')), base)
    studioRun(root, ['--mix-only', '--bounces', '1'])
    const shallow = decoded(vgi(out, 'chamber'), 3)
    assert.ok(shallow[8] < gunzipSync(expected)[8])
    studioRun(root, ['--mix-only'])
    assert.deepEqual(readFileSync(vgi(out, 'chamber')), expected)
    assert.deepEqual(readFileSync(vgi(root, 'chamber')), base)
    studioRun(root, ['--mix-only', '--paths', join(out, 'paths'), '--gain', '0.5'], 0, 'variant')
    const half = decoded(vgi(join(root, 'variant'), 'chamber'), 3)
    assert.ok(half[8] > gunzipSync(base)[8] && half[8] < gunzipSync(expected)[8])
    assert.deepEqual(readFileSync(vgi(out, 'chamber')), expected)
    const surface = join(root, 'geometry', 'reflect.surfaces')
    const data = readFileSync(surface)
    data[0]++
    writeFileSync(surface, data)
    assert.match(studioRun(root, ['--mix-only', 'reflect'], 1), /Cache no longer matches/)
    console.log(
      'PASS diffuse colour transfer, absorption, direct emission, shadow occlusion, normal splits, decay, gain, cache identity',
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

// A vertex count alone cannot catch a reordered mesh or changed materials.
// Reproduce the bytes read by the kernel from an independent Node reader.
function sceneDigest(studio, id) {
  const read = (room, ext) => readFileSync(join(studio, 'geometry', room + '.' + ext))
  const tri = read(id, 'bin')
  const paint = read(id, 'surfaces')
  const hash = createHash('sha256').update(tri)
  assert.equal(tri.length / 36, paint.length / 4)
  const neighbour = { orangery: 'promenade', promenade: 'orangery' }[id]
  if (neighbour) {
    const other = read(neighbour, 'bin')
    for (let j = 8; j < other.length; j += 12)
      other.writeFloatLE(other.readFloatLE(j) + (id === 'orangery' ? 24 : -24), j)
    hash.update(other)
  }
  hash.update(paint)
  if (neighbour) hash.update(read(neighbour, 'surfaces'))
  const data = read(id, 'corners')
  let n = 0,
    p = 0
  while (p < data.length) {
    const size = data.readUInt32LE(p)
    p += 4
    assert.ok(size > 0 && p + size * 24 <= data.length)
    const pairs = Buffer.allocUnsafe(size * 24)
    for (let j = 0; j < size; j++) {
      const xyz = p + 12 * j,
        normal = xyz + 12 * size
      data.copy(pairs, 24 * j, xyz, xyz + 12)
      data.copy(pairs, 24 * j + 12, normal, normal + 12)
    }
    hash.update(pairs)
    p += size * 24
    n += size
  }
  assert.equal(p, data.length)
  return { n, digest: hash.digest('hex') }
}

function verifyCatalogue() {
  const studio = process.env.STUDIO
  assert.ok(studio, 'Set STUDIO to the single-bounce export directory')
  const base = process.env.BOUNCE_IN || join(studio, 'bounce')
  const out = process.env.TRANSPORT_OUT || join(studio, 'transport')
  let count = 0,
    changed = 0,
    rays = 0,
    total = 0,
    original = 0,
    clipped = 0
  const delta = [0, 0, 0]
  const selected = process.env.CHECK_ROOM
    ? rooms.filter((r) => r.id === process.env.CHECK_ROOM)
    : rooms
  assert.ok(selected.length, 'CHECK_ROOM must name a room')
  for (const { id } of selected) {
    const report = readStats(out, id)
    assert.equal(report.room, id)
    assert.equal(report.solver, sha(readFileSync('studio/transfer.cpp')))
    const { n, digest } = sceneDigest(studio, id)
    assert.equal(digest, report.scene, id + ' geometry, surface or corner order changed')
    assert.equal(n, report.corners)
    assert.ok(report.unique > 0 && report.unique <= n)
    assert.equal(report.queries[0], report.samples * report.unique)
    for (let k = 1; k < 4; k++) assert.ok(report.queries[k] <= report.queries[k - 1])
    assert.ok(report.queries[4] > 0)
    assert.ok(report.energy.flat().every((v) => v >= 0 && Number.isFinite(v)))
    assert.ok(existsSync(join(process.env.TRANSPORT_PATHS || join(out, 'paths'), id + '.npz')))
    const src = decoded(join(base, id + '.vgi'), n)
    assert.equal(sha(src), report.base)
    const dst = decoded(vgi(out, id), n)
    assert.equal(readFileSync(vgi(out, id)).length, report.bytes)
    let altered = 0,
      capped = 0
    const gain = [0, 0, 0]
    for (let j = 8; j < dst.length; j += 3) {
      let any = false
      for (let k = 0; k < 3; k++) {
        const d = dst[j + k] - src[j + k]
        assert.ok(d >= 0, 'indirect transport should only add energy')
        any ||= d !== 0
        if (d > 0 && dst[j + k] === 255) capped++
        gain[k] += d
      }
      if (any) altered++
    }
    for (let k = 0; k < 3; k++) {
      assert.ok(Math.abs(gain[k] / (n * 255) - report.delta[k]) < 1e-6)
      delta[k] += gain[k]
    }
    assert.equal(altered, report.changed)
    assert.equal(capped, report.clipped)
    rays += report.queries.reduce((a, b) => a + b, 0)
    changed += altered
    clipped += capped
    count += n
    total += report.bytes
    original += report.originalBytes
  }
  console.log('PASS verified room files', {
    rooms: selected.length,
    count,
    changed,
    clipped,
    rays,
    total,
    original,
    mean: delta.map((v) => Number((v / (count * 255)).toFixed(7))),
  })
}
if (!process.argv.includes('--catalogue-only')) verifyKernel()
if (process.argv.includes('--catalogue-only') || process.argv.includes('--catalogue')) verifyCatalogue()
