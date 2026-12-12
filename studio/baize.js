// Bake contact shading for table pieces. No player state enters this pass.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { rooms, table } from '../public/plan.js'
import { receivers } from '../public/baize.js'
const base = process.env.STUDIO
if (!base) throw new Error('Set STUDIO to the directory containing geometry/')
const folder = join(base, 'felt')
const geometry = join(base, 'geometry')
const out = process.env.BAIZE_OUT || 'public/materials/baize'
const compiler = join(folder, 'receiver')
const N = +(process.env.BAIZE_SOURCE || 384),
  K = +(process.env.BAIZE_RAYS || 64)
const size = +(process.env.BAIZE_SIZE || 192)
const trace = process.env.BAIZE_REUSE !== '1'
mkdirSync(folder, { recursive: true })
mkdirSync(out, { recursive: true })
if (trace)
  execFileSync(process.env.CXX || 'g++', [
    '-O3',
    '-std=c++17',
    'studio/baize.cpp',
    '-l:libembree4.so.4',
    '-o',
    compiler,
  ])
for (const r of rooms) {
  const ids = receivers(r)
  if (!ids.length || (process.argv.length > 2 && !process.argv.slice(2).includes(r.id))) continue
  const ranges = JSON.parse(readFileSync(join(geometry, r.id + '.tables.json')))
  const canvas = createCanvas(size * ids.length, size)
  const c = canvas.getContext('2d')
  c.imageSmoothingQuality = 'high'
  for (const [i, { id, height, half }] of ids.entries()) {
    const t = table(id)
    const { first, count } = ranges[id]
    const dest = join(folder, id + (height ? '-board' : '') + '-' + N + '-' + K + '.r8')
    if (trace && (height || process.env.BAIZE_TOP_ONLY !== '1'))
      execFileSync(
        compiler,
        [
          join(geometry, r.id + '.bin'),
          first,
          count,
          t.x - r.x,
          t.z - r.z,
          half || t.radius,
          ['cards', 'council'].includes(r.id) ? 24 : 8,
          N,
          K,
          +(r.id === 'orangery'),
          dest,
          height,
        ].map(String),
      )
    const data = readFileSync(dest)
    if (data.length !== N * N || !data.some((v) => v > 4)) throw new Error(id + ' invalid illumination')
    const crop = createCanvas(N, N)
    const painter = crop.getContext('2d')
    const pixels = painter.createImageData(N, N)
    for (let p = 0; p < data.length; p++) {
      const j = p * 4
      pixels.data[j] = pixels.data[j + 1] = pixels.data[j + 2] = data[p]
      pixels.data[j + 3] = 255
    }
    painter.putImageData(pixels, 0, 0)
    c.drawImage(crop, i * size, 0, size, size)
  }
  const bytes = canvas.toBuffer('image/webp', 93)
  writeFileSync(join(out, r.id + '.webp'), bytes)
  console.log(r.id, ids.length, bytes.length)
}
