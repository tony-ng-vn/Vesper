// Verify all three representations at off-grid positions, exercise stale
// response recovery, and measure decoder CPU separately from the network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { rooms } from '../public/plan.js'
import { packAsset, roomFiles } from '../scripts/asset-wire.js'
const url = '/materials/probes.bin'
const raw = readFileSync('public' + url)
const source = readFileSync('public/probes.js', 'utf8')
  .replace(/^import .*$/gm, '')
  .replace(/^export /gm, '')
const open = new Function(
  'rooms',
  'fetch',
  source + '\nreturn {decode,loadProbes,lightRooms,probe,probeDirection,probeSun}',
)
const prior = Buffer.from(raw)
const cells = raw[4] * raw[5] ** 2 * raw[6]
const offset = raw.length - cells * raw[7]
prior.write('VPR2')
for (let channel = 0; channel < 7; channel++) {
  let last = 0
  for (let i = 0; i < cells; i++) {
    const v = raw[offset + 7 * i + channel]
    prior[offset + cells * channel + i] = v - last
    last = v
  }
}
const shipped = packAsset(url, raw)
assert.equal(shipped.toString('ascii', 0, 4), 'VPR3')
const a = gzipSync(prior, { level: 9 }),
  b = packAsset(url, raw, { gzipBins: true })
const read = async (data) => {
  const client = open(rooms, async (file) => {
    assert.equal(file, url)
    return new Response(data)
  })
  assert.equal(await client.loadProbes(), true)
  return client
}
const all = await Promise.all([raw, prior, a, shipped, b].map(read))
const fields = new Map(roomFiles('materials/probes.bin', raw))
const part = (id) => 'materials/fields/' + id + '.bin'
assert.equal(fields.size, rooms.length)
const requested = []
const streamed = open(rooms, async (path) => {
  requested.push(path)
  return new Response(fields.get(path.slice(1)) || null, {
    status: fields.has(path.slice(1)) ? 200 : 404,
  })
})
let entryBytes = 0
for (const r of rooms) {
  const visible = streamed.lightRooms(r)
  // The actual visibility bound includes exactly the host room and the
  // four open sides. Every possible turn retains the same incoming light.
  for (const room of rooms) {
    const throughDoor =
      (room.x === r.x || room.z === r.z) && Math.hypot(room.x - r.x, room.z - r.z) <= 24
    assert.equal(visible.includes(room), throughDoor)
  }
  for (const { id } of visible) {
    assert.ok(fields.has(part(id)))
    if (r.id === 'arena') entryBytes += fields.get(part(id)).length
    const result = streamed.loadProbes(id)
    assert.deepEqual(await Promise.all([result, streamed.loadProbes(id)]), [true, true])
  }
}
assert.equal(requested.length, rooms.length)
assert.ok(entryBytes < b.length / 3)
all.push(streamed)
// A good CRC from the wrong room is still the wrong light. Recover once
// from the complete field, sharing work with a simultaneous second request.
let full = 0
const stale = open(rooms, async (path) => {
  if (path === url) {
    full++
    return new Response(b)
  }
  return new Response(fields.get(part('dorm')))
})
assert.deepEqual(await Promise.all(['arena', 'home'].map((id) => stale.loadProbes(id))), [true, true])
assert.equal(full, 1)
all.push(stale)
const corrupt = Buffer.from(raw)
corrupt[corrupt.length - 1] ^= 1
assert.throws(() => Array.from(roomFiles('materials/probes.bin', corrupt)), /integrity/)
const n = 2048
for (let i = 0; i < n; i++) {
  const r = rooms[i % rooms.length]
  const p = [
    r.x + Math.sin(i * 2.6) * 11.9,
    (r.v <= -2 ? -3.6 : 0) + (i % 81) * 0.173,
    r.z + Math.cos(i * 0.74) * 11.9,
    r,
  ]
  const query = (m) => [...m.probe(...p), m.probeSun(...p), ...m.probeDirection(...p)]
  const ref = query(all[0])
  for (const m of all.slice(1)) assert.deepEqual(query(m), ref)
}
const retry = Buffer.from(shipped)
retry[offset + 23] ^= 64
let response = retry
const fallback = open(rooms, async () => new Response(response))
assert.equal(await fallback.loadProbes(), false)
assert.deepEqual(fallback.probe(0, 1.81, 0, rooms[0]), [1, 1, 1])
response = b
assert.equal(await fallback.loadProbes(), true)
const decode = all[0].decode
let costs = [[], []]
for (let i = 0; i < 24; i++) {
  for (const k of i % 2 ? [0, 1] : [1, 0]) {
    const cpu = process.cpuUsage()
    const field = decode(Uint8Array.from(gunzipSync(k ? b : a)).buffer)
    const dt = process.cpuUsage(cpu)
    assert.deepEqual(Buffer.from(field.bytes), raw)
    if (i >= 6) costs[k].push((dt.user + dt.system) / 1e3)
  }
}
const med = (a) => +a.sort((a, b) => a - b)[a.length >> 1].toFixed(3)
console.log({
  locations: n,
  layouts: all.length,
  raw: raw.length,
  VPR2: a.length,
  VPR3: b.length,
  entryBytes,
  fullTour: [...fields.values()].reduce((sum, part) => sum + part.length, 0),
  gunzipAndDecodeCpuMs: costs.map(med),
})
