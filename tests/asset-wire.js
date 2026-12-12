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
import { packAsset, wireFiles } from '../scripts/asset-wire.js'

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
 return {readAsset,loadVistas,bouncedLight,decodeKit,kit,distant}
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
