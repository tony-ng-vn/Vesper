// Check every actual enamel face and wall bracket against the built room.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import * as plan from '../public/plan.js'
import { seatsAt } from '../public/life.js'
import { furnish } from '../public/furnish.js'
import { basinWater } from '../public/basin.js'
const palaceKit = new Function(
  'basinWater',
  readFileSync(process.env.PALACE || 'public/palace.js', 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '') + ';return {palace,envelope,fountains}',
)(basinWater)
const source = readFileSync(process.env.WORLD || 'public/world.js', 'utf8')
  .replace(/^export const workshopReady = loadWorkshop\(\)$/m, '')
  .replace(/^export /gm, '')
  .replace(/^import .*$/gm, '')
const roomModel = new Function(
  'T',
  'plan',
  'seatsAt',
  'furnish',
  'palaceKit',
  'files',
  `
   const { roomAt, rooms, tables, level, distance } = plan
   const { palace, envelope, fountains } = palaceKit
   const matchMedia=()=>({matches:true}),sign=(name,target)=>Object.assign(new T.Texture(),{userData: {enamel:!!target,name}})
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
  palaceKit,
  ['atelier', 'watch'].map(
    (name) => Uint8Array.from(readFileSync('public/materials/' + name + '.bin')).buffer,
  ),
)

let count = 0,
  obstructed = 0,
  loose = 0
for (const r of plan.rooms) {
  const group = roomModel(r)
  const solids = group.children.filter(
    (obj) =>
      !obj.userData.basic &&
      !obj.userData.low &&
      !obj.userData.chairs &&
      obj.geometry.attributes.finish,
  )
  for (const layer of group.children) {
    const texture = layer.material?.uniforms?.surface?.value?.userData
    if (!texture?.enamel) continue
    const v = layer.geometry.attributes.position
    {
      assert([20, 36].includes(v.count), r.id + ' plate vertex count')
      const face = Array.from({ length: 4 }, (_, i) => new T.Vector3().fromBufferAttribute(v, i))
      const n = new T.Triangle(face[0], face[2], face[1]).getNormal(new T.Vector3())
      const front = face.map((p) => p.clone().addScaledVector(n, 0.022))
      const back = Array.from({ length: v.count }, (_, i) => new T.Vector3().fromBufferAttribute(v, i))
      const supports =
        v.count === 20
          ? [new T.Box3().setFromPoints(back)]
          : [
              new T.Box3().setFromPoints(back.slice(20, 28)),
              new T.Box3().setFromPoints(back.slice(28, 36)),
            ]
      const reached = supports.map(() => false)
      const bounds = new T.Box3().setFromPoints([...front, ...face]).expandByScalar(0.0001)
      const triangle = new T.Triangle()
      let occlusion = 0,
        max = -999
      for (const obj of solids) {
        if (
          !obj.geometry.boundingBox.intersectsBox(bounds) &&
          supports.every((s) => !s.intersectsBox(obj.geometry.boundingBox))
        )
          continue
        const index = obj.geometry.index.array,
          points = obj.geometry.attributes.position
        for (let i = 0; i < index.length; i += 3) {
          triangle.a.fromBufferAttribute(points, index[i])
          triangle.b.fromBufferAttribute(points, index[i + 1])
          triangle.c.fromBufferAttribute(points, index[i + 2])
          for (let i = 0; i < supports.length; i++)
            if (!reached[i] && supports[i].intersectsTriangle(triangle)) reached[i] = true
          if (bounds.intersectsTriangle(triangle)) {
            occlusion++
            max = Math.max(
              max,
              ...[triangle.a, triangle.b, triangle.c].map((p) => p.clone().sub(face[0]).dot(n)),
            )
          }
        }
      }
      count++
      if (reached.some((v) => !v)) {
        console.log('unattached', r.id, '->', texture.name, reached, face[0].toArray())
        loose++
      }
      if (occlusion > 0) {
        console.log(r.id, '->', texture.name, occlusion, max, face[0].toArray())
        obstructed++
      }
    }
  }
}
assert(count >= 60)
assert.equal(obstructed, 0)
assert.equal(loose, 0)
console.log({ count, obstructed, loose })
