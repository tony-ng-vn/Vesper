// Check the delivered charts against the actual model. A shadow must never
// reach a chip, the underside of a card or a second table in the same room.
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import * as T from 'three'
import { receivers, coverTables, layout } from '../public/baize.js'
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
  const { cols, rows } = layout(cells)
  const size = image.height / rows
  assert.equal(image.width, size * cols)
  assert(Math.max(image.width, image.height) <= 2048)
  const chartV = (uv, i) => (uv.getY(i) * 2) % 1
  const cellAt = (uv, i) =>
    Math.floor(uv.getX(i) * cols) + Math.floor((1 - chartV(uv, i)) * rows) * cols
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
    const samples = c.getImageData(
      (index % cols) * size,
      Math.floor(index / cols) * size,
      size,
      size,
    ).data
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
    const printOn = cells.find((s) => s.id === t.id && s.print)
    let deckTris = 0,
      deckVerts = 0,
      paper = 0,
      metal = 0,
      cardTris = 0,
      coinTris = 0
    for (let i = 0; i < uv.count; i++) {
      const hit = uv.getY(i) > 0
      const mm = Math.round(position.getY(i) * 1000)
      if (!hit) {
        assert.equal(uv.getX(i), 0)
        unused++
        continue
      }
      const cell = cellAt(uv, i)
      const ux = uv.getX(i) * cols - (cell % cols) - 0.5
      const vz = (1 - chartV(uv, i)) * rows - Math.floor(cell / cols) - 0.5
      assert.equal(games[cell], t.id, t.id + ' wrong column')
      const { height, half = t.radius, print } = cells[cell]
      assert.equal(!!print, uv.getY(i) > 0.5)
      if (print) {
        if (print === 'card' && [1006, 1136, 1164].includes(mm)) {
          assert.equal(finish.getX(i), 4)
          const seal = mm === 1164
          assert.equal(cells[cell].slot, seal ? 2 : 0)
          assert(Math.abs(normal.getY(i) - (seal ? 1 : 0)) < 0.0001)
          assert((Math.abs(ux) * 196) / 0.9 + (Math.abs(vz) * 303) / 0.9 < 40)
          deckVerts++
          continue
        }
        assert(normal.getY(i) > 0.999)
        const u = ux / 0.9
        const v = vz / 0.9
        // Recover the intended handedness for every seat, including a
        // half-turn. The positive X and Z directions must both agree.
        const token = print === 'card' && mm !== 1022
        const dx = position.getX(i) + r.x - t.x,
          dz = position.getZ(i) + r.z - t.z
        const a =
          (Math.PI / 3) *
          Math.round(
            (Math.atan2(dx, dz) - (token ? Math.atan2(0.51, 0.68 * t.radius) : 0)) / (Math.PI / 3),
          )
        const ox = token ? 0.51 : (cells[cell].slot - 1) * (print === 'card' ? 0.21 : 0.261)
        const oz = t.radius * (token ? 0.68 : print === 'card' ? 0.704 : 0.593)
        const rx = dx * Math.cos(a) - dz * Math.sin(a) - ox
        const rz = dz * Math.cos(a) + dx * Math.sin(a) - oz
        const w = print === 'chip' ? 0.192 : token ? (0.172 * 196) / 62 : 0.196
        const h = print === 'chip' ? 0.192 : token ? (0.172 * 303) / 62 : 0.303
        assert(Math.hypot(rx - w * u, rz - h * v) < 0.00015, t.id + ' print alignment')
        if (print === 'card' && mm === 1022) {
          assert(Math.abs(Math.abs(u) - 0.5) < 0.00015 && Math.abs(Math.abs(v) - 0.5) < 0.00015)
          assert.equal(finish.getX(i), 4)
          paper++
        } else {
          assert(Math.abs(u) <= 0.5002 && Math.abs(v) <= 0.5002)
          if (print === 'card') {
            assert.equal(finish.getX(i), 4)
            assert(Math.abs(position.getY(i) - 1.1285) < 0.0002)
            assert(Math.hypot(196 * u, 303 * v) < 31.05)
          } else {
            assert.equal(finish.getX(i), 1)
            assert([1, 2, 3].some((k) => Math.abs(position.getY(i) - 1.0145 - 0.044 * k) < 0.0002))
          }
          metal++
        }
        continue
      }
      if (!height) assert.equal(finish.getX(i), 4, t.id + ' wrong material')
      assert(normal.getY(i) > 0.999)
      assert(height ? Math.abs(position.getY(i) - height) < 0.0002 : [994, 1006].includes(mm))
      heights.add(mm)
      const x = ux * 2 * half
      const z = vz * 2 * half
      worst = Math.max(
        worst,
        Math.hypot(x + t.x - r.x - position.getX(i), z + t.z - r.z - position.getZ(i)),
      )
      mapped++
    }
    assert.equal(heights.size, 1 + cells.filter((s) => s.id === t.id && !s.print).length, t.id)
    const ids = obj.geometry.index.array
    for (let i = 0; i < ids.length; i += 3) {
      const active = uv.getY(ids[i]) > 0
      if (active && printOn && cells[cellAt(uv, ids[i])].print) {
        if (
          printOn.print === 'card' &&
          [1006, 1136, 1164].includes(Math.round(1000 * position.getY(ids[i])))
        )
          deckTris++
        else if (Math.abs(position.getY(ids[i]) - 1.022) < 0.0002) cardTris++
        else coinTris++
      }
      assert.equal(active, uv.getY(ids[i + 1]) > 0, t.id + ' mixed contact')
      assert.equal(active, uv.getY(ids[i + 2]) > 0, t.id + ' mixed contact')
    }
    if (printOn) {
      const hand = printOn.print === 'card'
      const decks = hand && t.id !== 'formula' && t.id !== 'oracle'
      assert.equal(deckTris, decks ? 30 : 0, t.id + ' deck triangles')
      assert.equal(deckVerts, decks ? 60 : 0, t.id + ' deck verts')
      assert.equal(cardTris, hand ? 36 : 0)
      assert.equal(coinTris, hand ? 72 : 216)
      assert.equal(paper, hand ? 72 : 0)
      assert.equal(metal, hand ? 150 : 450)
    }
    surfaces++
  }
}
assert.equal(surfaces, plan.tables.length - 2)
assert(worst < 0.00027)
console.log({ surfaces, charts, bytes, memory, uvCost, worst, mapped, unused })
