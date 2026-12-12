// Display all the production room plates without WebGL. Verify that the
// mount, the navigation labels and the concealed route stay in agreement.
import assert from 'node:assert/strict'
import { worldSource } from '../studio/world-source.js'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import * as T from 'three'
import { createCanvas, Path2D, GlobalFonts } from '@napi-rs/canvas'
import { rooms } from '../public/plan.js'

const artSource = (file) =>
  readFileSync(file, 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '')
GlobalFonts.registerFromPath(
  'node_modules/@fontsource/cinzel/files/cinzel-latin-500-normal.woff2',
  'Cinzel',
)
const document = { createElement: () => createCanvas(1, 1) }
const { sign, dies } = new Function(
  'T',
  'document',
  'Path2D',
  artSource(process.env.ART || 'public/art.js') + '\nreturn {sign,dies:roomDies}',
)(T, document, Path2D)
const plate = new Function(
  'T',
  'rooms',
  'sign',
  `
  const matchMedia = () => ({matches:true})
  const roomAt=(x,z)=>rooms.find(r=>r.x===x&&r.z===z)
  ${worldSource(process.env.WORLD || 'public/world.js')}
  return (r)=>{
    if (!r){
      tex=new Proxy({}, {get:(cache,id)=>cache[id]??=new T.Texture()})
      root=new T.Group()
      room=rooms.find(t=>t.id==='tunnel')
      layers={}
      reset()
      startMesh()
      wall(0)
      return !!root.userData.door && !names.vault && Object.values(layers).every(l=>!l.texture.userData?.enamel)
    }
    room=rooms[0]
    layers={}
    reset()
    const texture=roomSign(r.name.toUpperCase())
    decal(texture,0,4.978,-10.96,4.1,.67)
    return {texture,dst:Object.values(layers)[0],groups:Object.keys(layers).length}
  }
`,
)(T, rooms, sign)
assert(plate(), 'the concealed doorway must not advertise its destination')
const sheet = createCanvas(1680, 11 * 148 + 10)
const ctx = sheet.getContext('2d')
ctx.fillStyle = '#211912'
ctx.fillRect(0, 0, sheet.width, sheet.height)
const emblems = new Set()
const lettering = new Set()
assert.deepEqual(Object.keys(dies).sort(), rooms.map((r) => r.id).sort())
const digest = (image) => createHash('sha256').update(image.data).digest('hex')
let triangles = 0
for (const [i, r] of rooms.entries()) {
  const { texture, dst, groups } = plate(r)
  assert.equal(groups, 1, r.id + ' extra draw')
  assert.equal(texture.colorSpace, T.SRGBColorSpace)
  assert.equal(texture, plate(r).texture, r.id + ' texture cache')
  assert.equal(texture.image.width, 832)
  assert.equal(texture.image.height, 136)
  const c = texture.image.getContext('2d')
  emblems.add(digest(c.getImageData(36, 28, 80, 80)))
  lettering.add(digest(c.getImageData(145, 13, 542, 110)))
  assert.equal(dst.p.length / 3, dst.uv.length / 2)
  assert.equal(dst.p.length / 3, dst.rgba.length / 4)
  assert.equal(dst.p.length / 3, dst.shift.length / 2)
  assert(dst.uv.every((n) => n >= 0 && n <= 1))
  assert(dst.p.every(Number.isFinite))
  assert(dst.i.every((i) => i >= 0 && i < dst.p.length / 3))
  const vertices = []
  for (let j = 0; j < dst.p.length; j += 3) vertices.push(new T.Vector3(...dst.p.slice(j, j + 3)))
  const bounds = new T.Box3().setFromPoints(vertices.filter((p) => p.y > 1))
  assert(bounds.min.z <= -11.76, r.id + ' support detached')
  assert(bounds.min.y > 4.48, r.id + ' head clearance')
  assert(bounds.max.y < 5.43, r.id + ' ceiling clearance')
  for (let j = 0; j < dst.i.length; j += 3) {
    const [a, b, c] = dst.i.slice(j, j + 3).map((k) => vertices[k])
    const triangle = new T.Triangle(a, b, c)
    assert(triangle.getArea() > 1e-6, r.id + ' degenerate triangle')
    if (Math.max(a.y, b.y, c.y) < 1) assert(triangle.getNormal(new T.Vector3()).y > 0.999)
    triangles++
  }
  ctx.drawImage(texture.image, 6 + 838 * (i % 2), 6 + 148 * (i >> 1))
}
assert.equal(emblems.size, rooms.length)
assert.equal(lettering.size, rooms.length)
assert(!sign('II   •   3').userData.enamel, 'clue card turned into navigation')
if (process.env.SHEET) writeFileSync(process.env.SHEET, sheet.toBuffer('image/png'))
console.log('Plate geometry passed', { rooms: rooms.length, emblems: emblems.size, triangles })
