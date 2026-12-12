// Extract the production meshes, including each room’s actual game layout, for
// the offline lighting pass. Skip alpha billboards and distant LOD duplicates.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import * as T from 'three'
import * as plan from '../public/plan.js'
import { seatsAt } from '../public/life.js'
import { furnish } from '../public/furnish.js'
import { palace } from '../public/palace.js'
const dir = process.env.STUDIO + '/geometry/'
mkdirSync(dir, { recursive: true })
const src = readFileSync('public/world.js', 'utf8')
  .replace(/^export const workshopReady = loadWorkshop\(\)$/m, 'decodeKit(buffer)')
  .replace(/^export /gm, '')
  .replace(/^import .*$/gm, '')
const getRoom = new Function(
  'T',
  'plan',
  'buffer',
  'palace',
  'seatsAt',
  'furnish',
  `
const {residents,rooms,roomAt,tables,level,distance,traversable,route}=plan
const matchMedia=()=>({matches:true}),sign=()=>({}),rand=()=>.5
${src}
tex=new Proxy({},{get:(_,prop)=>({uuid:prop})})
scene=new T.Scene()
return r=>{build(r);return built[r.id]}
`,
)(
  T,
  plan,
  Uint8Array.from(
    Buffer.concat([
      readFileSync('public/materials/atelier.bin'),
      readFileSync('public/materials/watch.bin'),
    ]),
  ).buffer,
  palace,
  seatsAt,
  furnish,
)
for (const r of plan.rooms) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(r.id)) continue
  const group = getRoom(r),
    parts = [],
    finishes = [],
    tableLayout = {},
    corners = []
  for (const child of group.children) {
    if (child.userData.low || child.userData.basic || !child.geometry.attributes.finish) continue
    const { attributes, index } = child.geometry,
      v = attributes.position.array
    const triangles = new Float32Array(index.array.length * 3)
    for (const [i, id] of index.array.entries())
      for (let j = 0; j < 3; j++) triangles[3 * i + j] = v[3 * id + j]
    // Colour and surface type for each Embree primitive, in scene order.
    // The first vertex identifies the homogeneous material of this face.
    const sample = Buffer.alloc(index.array.length / 3 * 4)
    for (let tri = 0; tri < index.array.length / 3; tri++) {
      const id = index.array[tri * 3]
      for (let j = 0; j < 3; j++)
        sample[tri * 4 + j] = Math.round(255 * Math.sqrt(Math.min(1, attributes.tint.array[id * 3 + j])))
      sample[tri * 4 + 3] = attributes.finish.array[id]
    }
    if (child.userData.chairs) {
      for (const { transform } of child.userData.chairs) {
        const output = triangles.slice(),
          point = new T.Vector3()
        for (let i = 0; i < output.length; i += 3)
          point.fromArray(output, i).applyMatrix4(transform).toArray(output, i)
        parts.push(Buffer.from(output.buffer))
        finishes.push(sample)
      }
    } else {
      parts.push(Buffer.from(triangles.buffer))
      finishes.push(sample)
      if (child.userData.table) {
        const count = triangles.length / 9
        tableLayout[child.userData.table.id] = {
          batch: corners.length / 2,
          first: parts.reduce((n, part) => n + part.length / 36, 0) - count,
          count,
        }
      }
      corners.push(Buffer.from(v.buffer), Buffer.from(attributes.normal.array.buffer))
    }
  }
  writeFileSync(
    dir + r.id + '.corners',
    Buffer.concat(
      corners.map((data, i) => {
        const header = Buffer.alloc(4)
        header.writeUInt32LE(data.length / 12)
        return i % 2 ? data : Buffer.concat([header, data])
      }),
    ),
  )
  writeFileSync(dir + r.id + '.tables.json', JSON.stringify(tableLayout))
  writeFileSync(dir + r.id + '.surfaces', Buffer.concat(finishes))
  writeFileSync(dir + r.id + '.bin', Buffer.concat(parts))
}
