// Extract the production meshes, including each room’s actual game layout, for
// the offline lighting pass. Skip alpha billboards and distant LOD duplicates.
import { worldSource } from './world-source.js'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import * as plan from '../public/plan.js'
import { seatsAt } from '../public/life.js'
import { furnish } from '../public/furnish.js'
import { palace } from '../public/palace.js'
const src = worldSource('public/world.js', 'decodeKit(buffer)')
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

// Chairs cast shadows but share one instanced mesh. They do not consume a
// section of a room's per-corner light map.
export function litMeshes(room) {
  return getRoom(room).children.filter(
    (child) => !child.userData.low && !child.userData.basic && child.geometry.attributes.finish,
  )
}
