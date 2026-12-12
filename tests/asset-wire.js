// No HTTP server required. Compare the shipped runtime readers directly,
// with all old, HTTP-decoded, and static-host representations in memory.
import { worldSource } from '../studio/world-source.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import * as T from 'three'
import * as codec from '../public/asset-wire.js'
import { rooms } from '../public/plan.js'
import { packAsset, wireFiles, roomFiles } from '../scripts/asset-wire.js'

const source = (name) =>
  readFileSync('public/' + name + '.js', 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '')
const bytes = (value) => Buffer.from(value.buffer, value.byteOffset, value.byteLength)
const digest = (value) => createHash('sha256').update(value).digest('hex')
const fileMap = new Map(wireFiles().map((key) => ['/' + key, readFileSync('public/' + key)]))
const kitFiles = ['/materials/atelier.bin', '/materials/watch.bin']
const rawLights = rooms.map(({ id }) => gunzipSync(fileMap.get('/materials/bounce/' + id + '.vgi')))
const vistaSource = gunzipSync(fileMap.get('/materials/vistas.vst'))
function packed(gzipBins) {
  return new Map([...fileMap].map(([name, raw]) => [name, packAsset(name, raw, { gzipBins })]))
}
function runtime(files) {
  const fetch = async (url) => {
    const data = files.get(url)
    if (!data) throw Error('Unexpected asset ' + url)
    return new Response(data)
  }
  const world = worldSource('public/world.js')
  const run = new Function(
    'T',
    'rooms',
    'matchMedia',
    'fetch',
    'codec',
    `
 const {unpackVista,unpackLight,unpackModel}=codec
 ${world}
 scene = new T.Scene()
 return {readAsset,loadVistas,bouncedLight,decodeKit,kit,distant,sightlines,scene}
 `,
  )
  const scene = run(T, rooms, () => ({ matches: false }), fetch, codec)
  const probes = new Function(
    'rooms',
    'fetch',
    source('probes') + '\nreturn {loadProbes,get() {return field}}',
  )(rooms, fetch)
  return { ...scene, probes }
}

async function compare(files, name) {
  const game = runtime(files)
  let packedBytes = 0
  for (const [url, data] of files) packedBytes += data.length
  for (const file of kitFiles) {
    const read = await game.readAsset(file, 4100)
    assert.deepEqual(
      Buffer.from(read),
      fileMap.get(file),
      'model coordinates or indices differ: ' + file,
    )
    game.decodeKit(read)
  }
  assert.ok(game.kit.chair?.length && game.kit.watch?.length)
  assert.equal(await game.probes.loadProbes(), true)
  assert.deepEqual(bytes(game.probes.get().bytes), fileMap.get('/materials/probes.bin'))
  for (const [i, { id }] of rooms.entries()) {
    const light = await game.bouncedLight(id, {})
    assert.ok(light, 'could not read ' + id)
    assert.equal(digest(bytes(light)), digest(rawLights[i].subarray(8)), id + ' light bytes changed')
  }
  await game.loadVistas()
  assert.equal(game.distant.size, rooms.length)
  let pos = 4,
    triangles = 0
  while (pos < vistaSource.length) {
    const n = vistaSource[pos++],
      count = vistaSource.readUInt32LE(pos)
    pos += 4
    const id = vistaSource.toString('ascii', pos, pos + n)
    pos += n
    const { position, color } = game.distant.get(id).geometry.attributes
    assert.equal(position.count, count * 3)
    assert.equal(color.count, count * 3)
    assert.equal(
      digest(bytes(position.array)),
      digest(vistaSource.subarray(pos, pos + count * 18)),
      id + ' distant geometry changed',
    )
    pos += count * 18
    for (let j = 0; j < count; j++)
      for (let k = 0; k < 3; k++) {
        const v = vistaSource[pos++],
          expected = Math.round((v * v) / 255)
        const a = j * 9 + k
        assert.equal(color.array[a], expected)
        assert.equal(color.array[a + 3], expected)
        assert.equal(color.array[a + 6], expected)
      }
    triangles += count
  }
  assert.equal(pos, vistaSource.length)
  console.log('PASS', name, files.size, 'files', triangles, 'vista triangles', packedBytes, 'bytes')
}
await compare(fileMap, 'original')
const http = packed(false),
  standalone = packed(true)
await compare(http, 'HTTP decoded')
await compare(standalone, 'standalone gzip')

const badFiles = new Map(standalone)
const badProbe = Buffer.from(http.get('/materials/probes.bin'))
badProbe[badProbe.length - 1] ^= 1
badFiles.set('/materials/probes.bin', badProbe)
badFiles.set(kitFiles[0], http.get(kitFiles[0]).subarray(0, 73))
const badLight = Buffer.from(gunzipSync(http.get('/materials/bounce/arena.vgi')))
badLight.writeUInt32LE(0xffffffff, 4)
badFiles.set('/materials/bounce/arena.vgi', gzipSync(badLight))
const badVista = Buffer.from(gunzipSync(http.get('/materials/vistas.vst')))
badVista.writeUInt32LE(0xffffffff, 5)
badFiles.set('/materials/vistas.vst', gzipSync(badVista))
const failed = runtime(badFiles)
assert.equal(await failed.probes.loadProbes(), false)
await assert.rejects(failed.readAsset(kitFiles[0], 1000), /model/i)
assert.equal(await failed.bouncedLight('arena', {}), undefined)
await failed.loadVistas()
assert.equal(failed.distant.size, 0)
console.log(
  'PASS corrupted probe, short workshop, invalid light and distant geometry use existing fallbacks',
)

// A shuffled tour with concurrent arrivals should contain each distant
// mesh once with all its original vertices and vertex colours.
const pieces = new Map(
  [...roomFiles('materials/vistas.vst', fileMap.get('/materials/vistas.vst'))].map(([path, bytes]) => [
    '/' + path,
    bytes,
  ]),
)
const path = (id) => '/materials/views/' + id + '.vst'
const full = runtime(standalone)
await full.loadVistas()
const tour = runtime(pieces)
assert.equal(pieces.size, rooms.length)
const coverage = new Set()
for (const r of rooms) {
  for (const open of [true, false]) {
    for (const quick of [true, false]) {
      const ids = tour.sightlines(r, open, quick)
      assert.ok(!ids.includes(r.id))
      if (!open) assert.ok(!ids.includes('vault'))
      for (const target of rooms) {
        // Every actually visible portal ray must have geometry. Test
        // collinear directions using world metres instead of grid indices.
        if (target === r || (!open && target.id === 'vault')) continue
        if (target.x !== r.x && target.z !== r.z) continue
        const span = Math.hypot(target.x - r.x, target.z - r.z)
        if (span <= 96 && (quick || span > 24))
          assert.ok(ids.includes(target.id), r.id + ' to ' + target.id)
      }
      for (const id of ids) coverage.add(id)
    }
  }
}
assert.equal(coverage.size, rooms.length)
await Promise.all([...coverage].reverse().flatMap((id) => [tour.loadVistas(id), tour.loadVistas(id)]))
assert.equal(tour.distant.size, rooms.length)
assert.equal(tour.scene.children.length, rooms.length)
for (const id of coverage) {
  const a = full.distant.get(id),
    b = tour.distant.get(id)
  assert.deepEqual(a.matrix.elements, b.matrix.elements)
  for (const k of ['position', 'color'])
    assert.deepEqual(b.geometry.attributes[k].array, a.geometry.attributes[k].array)
}
const stale = new Map(standalone)
stale.set(path('home'), pieces.get(path('dorm')))
stale.set(path('arena'), pieces.get(path('arena')))
const recovered = runtime(stale)
await recovered.loadVistas('arena')
await recovered.loadVistas('home')
assert.equal(recovered.distant.size, rooms.length)
assert.equal(recovered.scene.children.length, rooms.length)
console.log(
  'PASS streamed vistas, stale package recovery and shared requests',
  [false, true].map((quick) =>
    tour.sightlines(rooms[0], false, quick).reduce((n, id) => n + pieces.get(path(id)).length, 0),
  ),
  'tour',
  [...pieces.values()].reduce((n, part) => n + part.length, 0),
)
