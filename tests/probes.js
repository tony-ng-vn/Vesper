// Test the shipped file and public sampling API without a graphics context.
// Run from the project root with node tests/probes.js.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { clear, level, room, roomAt, rooms } from '../public/plan.js'
import { loadProbes, probe, probeDirection, probeSun } from '../public/probes.js'

const file = readFileSync(new URL('../public/materials/probes.bin', import.meta.url))
const n = file[4],
  width = file[5],
  layers = file[6],
  channels = file[7]
const keys = Array.from({ length: n }, (_, i) =>
  file.toString('ascii', 48 + i * 12, 60 + i * 12).replace(/\0+$/, ''),
)
const heights = Array.from({ length: layers }, (_, i) => file.readFloatLE(12 + 4 * i))
const heightAt = (r, i) => heights[i] + (r.v <= -2 ? -3.6 : 0)
assert.equal(file.toString('ascii', 0, 4), 'VPR1')
assert.deepEqual([n, width, layers, channels], [21, 25, 9, 7])
assert.deepEqual(keys, rooms.map((r) => r.id).sort())
assert.equal(file.length, 48 + n * (12 + width * width * layers * channels))

const arena = room('arena')
function unavailable() {
  assert.deepEqual(probe(0, 1.3, 0, arena), [1, 1, 1])
  assert.deepEqual(probeDirection(0, 1.3, 0, arena), [0, 0, 0])
  assert.equal(probeSun(0, 1.3, 0, arena), 0)
}

const realFetch = globalThis.fetch
try {
  unavailable()
  const damaged = Buffer.from(file)
  damaged[damaged.length - 1] ^= 7
  for (const fail of [
    () => {
      throw new TypeError('network unavailable')
    },
    async () => new Response('', { status: 404 }),
    async () => new Response(file.subarray(0, file.length - 1)),
    async () => new Response(damaged),
  ]) {
    globalThis.fetch = fail
    assert.equal(await loadProbes(), false)
    unavailable()
  }
  let requests = 0
  globalThis.fetch = async (url) => {
    assert.equal(url, '/materials/probes.bin')
    requests++
    return new Response(file)
  }
  const request = loadProbes()
  assert.equal(loadProbes(), request)
  assert.equal(await request, true)
  assert.equal(await loadProbes(), true)
  assert.equal(requests, 1)
} finally {
  globalThis.fetch = realFetch
}

const scratch = new Float32Array(3)
const neutral = [1, 1, 1]
for (const point of [
  [NaN, 0, 0, arena],
  [0, Infinity, 0, arena],
  [0, 1, 0, undefined],
  [0, 1, 0, { id: 'unknown' }],
  [24, 1, 0, arena],
]) {
  assert.equal(probe(...point, scratch), scratch)
  assert.deepEqual([...scratch], neutral)
  assert.equal(probeSun(...point), 0)
  assert.equal(probeDirection(...point, scratch), scratch)
  assert.deepEqual([...scratch], [0, 0, 0])
}

function close(a, b, eps = 1e-7) {
  assert.ok(Math.abs(a - b) < eps, a + ' versus ' + b)
}
function sample(...args) {
  return [...probe(...args), probeSun(...args), ...probeDirection(...args)]
}
function raw(r, ix, iy, iz) {
  const pos = ((keys.indexOf(r.id) * layers + iy) * width + iz) * width + ix
  const start = 48 + 12 * n + channels * pos
  return Array.from(file.subarray(start, start + channels), (b, k) =>
    k < 3 ? 0.76 + b / 510 : k === 3 ? b / 255 : (b - 128) / 127,
  )
}

let sampled = 0,
  portals = 0,
  walkable = 0
let brightest = 0,
  darkest = 2,
  maxStep = 0
for (const r of rooms) {
  // Independent indexing detects transposed storage, half-texel shifts,
  // subterranean origin mistakes, and accidentally sampling the next room.
  for (let iy = 0; iy < layers; iy++) {
    for (let iz = 0; iz < width; iz++) {
      for (let ix = 0; ix < width; ix++) {
        const v = sample(r.x + ix - 12, heightAt(r, iy), r.z + iz - 12, r)
        const ref = raw(r, ix, iy, iz)
        for (let k = 0; k < channels; k++) close(v[k], ref[k])
        sampled++
      }
    }
  }
  const mid = sample(r.x - 4.5, (heightAt(r, 2) + heightAt(r, 3)) / 2, r.z + 6.5, r)
  const mean = Array(channels).fill(0)
  for (const x of [7, 8])
    for (const y of [2, 3])
      for (const z of [18, 19]) {
        const corner = raw(r, x, y, z)
        for (let k = 0; k < channels; k++) mean[k] += corner[k] / 8
      }
  for (let k = 0; k < channels; k++) close(mid[k], mean[k])
  assert.deepEqual(sample(r.x, -40, r.z, r), sample(r.x, heightAt(r, 0), r.z, r))
  assert.deepEqual(sample(r.x, 40, r.z, r), sample(r.x, heightAt(r, layers - 1), r.z, r))

  // On the shared threshold both rooms must agree, including the ramp into
  // the undercroft, and both sides of the outdoor glasshouse.
  for (const [dx, dz] of [
    [1, 0],
    [0, 1],
  ]) {
    const neighbor = roomAt(r.x + 24 * dx, r.z + 24 * dz)
    if (!neighbor) continue
    portals++
    for (const side of [-2.04, -0.6, 0, 1.2, 2.04]) {
      const x = r.x + 12 * dx + side * dz,
        z = r.z + 12 * dz + side * dx
      const y = level(x, z) + 1.31
      const a = sample(x, y, z, r),
        b = sample(x, y, z, neighbor)
      for (let k = 0; k < channels; k++) close(a[k], b[k])
    }
  }

  let lo = 2,
    hi = 0,
    peak = 0,
    warmth = 0,
    count = 0
  for (let z = r.z - 10; z <= r.z + 10; z++)
    for (let x = r.x - 10; x <= r.x + 10; x++) {
      if (!clear(x, z, true)) continue
      const p = sample(x, level(x, z) + 1.3, z, r)
      count++
      const luma = 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]
      lo = Math.min(lo, luma)
      hi = Math.max(hi, luma)
      peak = Math.max(peak, p[3])
      warmth += p[0] - p[2]
      assert.ok(p.slice(0, 3).every((f) => f >= 0.76 && f <= 1.26))
      assert.ok(p[3] >= 0 && p[3] <= 1)
      assert.ok(Math.hypot(...p.slice(4)) <= 1.001)
      for (const [u, v] of [
        [x + 1, z],
        [x, z + 1],
      ]) {
        if (!clear(u, v, true)) continue
        const next = probe(u, level(u, v) + 1.3, v, r, scratch)
        for (let k = 0; k < 3; k++) maxStep = Math.max(maxStep, Math.abs(p[k] - next[k]))
      }
    }
  assert.ok(count > 100, r.id)
  assert.ok(hi - lo > 0.05, r.id + ' has a flat exposure')
  if (['prison', 'death', 'tunnel', 'vault', 'library'].includes(r.id)) assert.equal(peak, 0)
  else assert.ok(peak > 0.3, r.id + ' has no window or sun')
  const cool = ['prison', 'death', 'tunnel', 'exile', 'sky', 'horology'].includes(r.id)
  if (cool) assert.ok(warmth < 0, r.id)
  else assert.ok(warmth > 0, r.id)
  brightest = Math.max(brightest, hi)
  darkest = Math.min(darkest, lo)
  walkable += count
}
assert.ok(maxStep < 0.32)
const sunlight = probeDirection(1, 1.3, 9, arena)
assert.ok(sunlight[0] < -0.21 && sunlight[1] > 0.18 && sunlight[2] < 0)
assert.ok(probeSun(1, 1.3, 9, arena) > 0.55)
assert.ok(probeSun(6, 1.3, 0, arena) < 0.08)

// Report the CPU cost separately from the correctness checks. Avoid
// unstable wall-time assertions on a shared cloud worker.
let check = 0
const start = performance.now()
for (let i = 0; i < 100000; i++) {
  const r = rooms[i % rooms.length]
  check += probe(r.x + (i % 19) - 9.2, heightAt(r, 2) + 0.08, r.z + (i % 13) - 6.7, r, scratch)[1]
}
const ms = performance.now() - start
assert.ok(check > 90000 && check < 110000)
console.log(
  JSON.stringify({
    rooms: rooms.length,
    sampled,
    portals,
    walkable,
    bytes: file.length,
    deflatedBytes: deflateSync(file).length,
    luminance: [darkest, brightest].map((f) => +f.toFixed(3)),
    maxStep: +maxStep.toFixed(3),
    queries100kMs: +ms.toFixed(2),
  }),
)

// Optional browser check. Serve only the three local files in memory so no
// game server, session, GPU or external browser connection is required.
if (process.argv.includes('--browser')) {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-webgl', '--disable-gpu'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 752 }, isMobile: true })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    let mode,
      requests = 0
    await page.route('**/*', async (route) => {
      const path = new URL(route.request().url()).pathname
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
      if (['/probes.js', '/plan.js'].includes(path))
        return route.fulfill({
          contentType: 'text/javascript',
          body: readFileSync(new URL('../public' + path, import.meta.url)),
        })
      if (path !== '/materials/probes.bin') return route.abort()
      requests++
      if (mode === 'offline') return route.fulfill({ status: 503 })
      await new Promise((resolve) => setTimeout(resolve, 150))
      const body = Buffer.from(file)
      if (mode === 'corrupt') body[1700] ^= 8
      await route.fulfill({ contentType: 'application/octet-stream', body })
    })
    await page.goto('http://vesper.test/')
    for (mode of ['offline', 'corrupt', 'ready']) {
      const result = await page.evaluate(async () => {
        const { loadProbes, probe } = await import('/probes.js')
        const { room } = await import('/plan.js')
        const spot = () => probe(1, 1.3, 9, room('arena'))
        const first = loadProbes(),
          second = loadProbes()
        const early = spot()
        return { early, same: first === second, ok: await first, settled: spot() }
      })
      assert.deepEqual(result.early, neutral)
      assert.equal(result.same, true)
      assert.equal(result.ok, mode === 'ready')
      assert.deepEqual(result.settled, result.ok ? probe(1, 1.3, 9, arena) : neutral)
    }
    assert.equal(requests, 3)
    assert.deepEqual(errors, [])
    console.log('Mobile Chromium passed offline, damaged, slow and recovered probes')
  } finally {
    await browser.close()
  }
}
