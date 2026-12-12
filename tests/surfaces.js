// Offline checks for physical maps. The optional STUDIO/tex path points at
// the same untouched CC0 inputs as studio/materials.js. No network access.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const read = (name) => readFileSync(join('public/materials', name))
const bytes = ['ashlarNR2.webp', 'tilesNR.webp', 'tiles.webp', 'felt.webp'].map(
  (name) => read(name).length,
)
assert.ok(bytes[0] < read('ashlarNR.webp').length)
assert.ok(bytes[3] < read('felt.png').length * 0.2)

async function decode(data, width = 1024) {
  const img = await loadImage(data)
  assert.deepEqual([img.width, img.height], [width, width])
  const ctx = createCanvas(width, width).getContext('2d')
  ctx.drawImage(img, 0, 0)
  return ctx.getImageData(0, 0, width, width).data
}

const packed = await decode(read('ashlarNR2.webp'))
const legacy = await decode(read('ashlarNR.webp'))
const tile = await decode(read('tilesNR.webp'))
await decode(read('tiles.webp'))
const felt = await decode(read('felt.webp'), 640)
const light = await decode(read('felt.png'), 640)
const rms = (sum, n) => Number(Math.sqrt(sum / n).toFixed(4))
let power = [0, 0, 0],
  stone = 0,
  min = 255,
  max = 0

// Mirrors the exact GLSL dot product in unsigned-byte units.
const rough = (d, i) => 225 + 0.5 * d[i + 2] - 0.1685 * d[i] - 0.3315 * d[i + 1]
for (let i = 0; i < packed.length; i += 4) {
  const r = rough(packed, i)
  min = Math.min(min, r)
  max = Math.max(max, r)
  stone += r
}
const average = stone / (packed.length / 4)
assert.ok(min > 190 && max < 255 && Math.abs(average - 225) < 1)
for (let i = 0; i < light.length; i += 4)
  for (let k = 0; k < 3; k++) power[k] += (felt[i + k] - light[i + k]) ** 2
const feltRMS = power.map((v) => rms(v, light.length / 4))
assert.ok(feltRMS[0] < 1.7 && feltRMS[1] < 1.2 && feltRMS[2] < 2.4)
console.log(JSON.stringify({ bytes, average, min, max, feltRMS }))

// Report unfiltered and spatially filtered errors in 8-bit units. Both
// transform and error are affine, so the same filter can act on residuals.
function mipErrors(raw, got, packedRoughness) {
  let error = new Float32Array((raw.length / 4) * 3)
  for (let i = 0; i < raw.length; i += 4) {
    const j = (i / 4) * 3
    error[j] = got[i] - raw[i]
    error[j + 1] = got[i + 1] - raw[i + 1]
    error[j + 2] = (packedRoughness ? rough(got, i) : got[i + 2]) - raw[i + 2]
  }
  const mips = []
  for (let w = 1024; w >= 64; w >>= 1) {
    const n = w * w
    let normal = 0,
      gloss = 0
    for (let i = 0; i < error.length; i += 3) {
      normal += error[i] ** 2 + error[i + 1] ** 2
      gloss += error[i + 2] ** 2
    }
    mips.push({ w, xy: rms(normal, n), rough: rms(gloss, n) })
    const e = error
    error = new Float32Array((3 * n) / 4)
    for (let y = 0; y < w; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 3,
          j = ((y * w) / 4 + x / 2) * 3
        for (let k = 0; k < 3; k++) {
          const p = i + k,
            q = p + w * 3
          error[j + k] = 0.25 * (e[p] + e[p + 3] + e[q] + e[q + 3])
        }
      }
    }
  }
  return mips
}

if (process.env.STUDIO) {
  async function fixture(key) {
    const source = (part) =>
      decode(readFileSync(join(process.env.STUDIO, 'tex', key + '-' + part + '.jpg')))
    const normal = await source('nor_gl'),
      arm = await source('arm')
    for (let i = 2; i < normal.length; i += 4) normal[i] = arm[i - 1]
    return normal
  }
  const ash = await fixture('stone_block_wall')
  const before = mipErrors(ash, legacy, false)
  const after = mipErrors(ash, packed, true)
  const granite = mipErrors(await fixture('granite_tile_04'), tile, false)
  assert.ok(after[0].xy < before[0].xy && after[0].rough < 0.22 * before[0].rough)
  assert.ok(after.every((v, i) => v.rough < before[i].rough && v.xy <= before[i].xy + 0.1))
  assert.ok(granite[0].xy < 4.4 && granite[0].rough < 7.3)
  console.log(JSON.stringify({ before, after, granite }))
}
