// Check the delivered charts against the actual model. A shadow must never
// reach a chip, the underside of a card or a second table in the same room.
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import * as T from 'three'
import { receivers, coverTables } from '../public/baize.js'
import * as plan from '../public/plan.js'
import { seatsAt } from '../public/life.js'
import { furnish } from '../public/furnish.js'
import * as palaceKit from '../public/palace.js'
const folder = process.env.ATLAS || 'public/materials/baize'
const source = readFileSync(process.env.WORLD || 'public/world.js', 'utf8')
  .replace(/^export const workshopReady = loadWorkshop\(\)$/m, '')
  .replace(/^export /gm, '')
  .replace(/^import .*$/gm, '')
const roomModel = new Function(
  'T',
  'plan',
  'seatsAt',
  'furnish',
  'coverTables',
  'palaceKit',
  'files',
  `
   const { roomAt, rooms, tables, level, distance } = plan
   const { palace, envelope, fountains } = palaceKit
   const matchMedia=()=>({matches:true}),sign=()=>new T.Texture()
   ${source}
   for (const file of files) decodeKit(file)
   scene = new T.Scene()
   cast = new T.Scene()
   tex = new Proxy({}, {get:(textures,name)=>textures[name]??=new T.Texture()})
   sampler = {load:()=>new T.Texture()}
   bouncedLight=async()=>{}
   illuminate=async()=>{}
   return r=>{
     build(r)
     return built[r.id]
   }
`,
)(
  T,
  plan,
  seatsAt,
  furnish,
  coverTables,
  palaceKit,
  ['atelier', 'watch'].map(
    (name) => Uint8Array.from(readFileSync('public/materials/' + name + '.bin')).buffer,
  ),
)
let surfaces = 0,
  bytes = 0,
  memory = 0,
  uvCost = 0,
  worst = 0,
  charts = 0,
  mapped = 0,
  unused = 0
for (const r of plan.rooms) {
  const group = roomModel(r)
  const cells = receivers(r)
  const games = cells.map((s) => s.id)
  const atlas = group.userData.maps.baize
  if (!games.length) {
    assert(!atlas)
    continue
  }
  const field = r.id === 'arena' ? 'parquet' : 'feltLight'
  assert.equal(group.userData.full.uniforms[field].value, atlas)
  const path = join(folder, r.id + '.webp')
  const image = await loadImage(path)
  const size = image.height
  assert.equal(image.width, size * games.length)
  const c = createCanvas(image.width, image.height).getContext('2d')
  c.drawImage(image, 0, 0)
  charts++
  bytes += statSync(path).size
  memory += (4 * image.width * image.height * 4) / 3
  for (const obj of group.children) {
    const t = obj.userData.table
    if (!t || obj.userData.low || !games.includes(t.id)) continue
    const index = games.indexOf(t.id)
    const { position, normal, finish, uv } = obj.geometry.attributes
    const samples = c.getImageData(index * size, 0, size, size).data
    let shadow = 0,
      edge = 0
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const n = samples[4 * (x + y * size)]
        if (n > 80) shadow++
        if (x < 2 || x >= size - 2 || y < 2 || y >= size - 2) edge = Math.max(edge, n)
      }
    assert(shadow > size * size * 0.01, t.id + ' missing blockers')
    assert(edge < 35, t.id + ' touches adjacent chart')
    assert(uv.normalized && uv.array instanceof Uint16Array)
    uvCost += uv.array.byteLength
    const heights = new Set()
    for (let i = 0; i < uv.count; i++) {
      const hit = uv.getY(i) > 0
      const mm = Math.round(position.getY(i) * 1000)
      if (!hit) {
        assert.equal(uv.getX(i), 0)
        unused++
        continue
      }
      const cell = Math.floor(uv.getX(i) * games.length)
      assert.equal(games[cell], t.id, t.id + ' wrong column')
      const { height, half = t.radius } = cells[cell]
      if (!height) assert.equal(finish.getX(i), 4, t.id + ' wrong material')
      assert(normal.getY(i) > 0.999)
      assert(height ? Math.abs(position.getY(i) - height) < 0.0002 : [994, 1006].includes(mm))
      heights.add(mm)
      const x = (uv.getX(i) * games.length - cell - 0.5) * 2 * half
      const z = (0.5 - uv.getY(i)) * 2 * half
      worst = Math.max(
        worst,
        Math.hypot(x + t.x - r.x - position.getX(i), z + t.z - r.z - position.getZ(i)),
      )
      mapped++
    }
    assert.equal(heights.size, 1 + games.filter((id) => id === t.id).length, t.id)
    const ids = obj.geometry.index.array
    for (let i = 0; i < ids.length; i += 3) {
      const active = uv.getY(ids[i]) > 0
      assert.equal(active, uv.getY(ids[i + 1]) > 0, t.id + ' mixed contact')
      assert.equal(active, uv.getY(ids[i + 2]) > 0, t.id + ' mixed contact')
    }
    surfaces++
  }
}
assert.equal(surfaces, plan.tables.length - 2)
assert(worst < 0.00027)
console.log({ surfaces, charts, bytes, memory, uvCost, worst, mapped, unused })
