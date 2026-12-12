// Common self-contained source for the viewer and transparent portraits.
import { readFileSync as read } from 'node:fs'
import { residents, roomAt, setting } from '../public/plan.js'
import { games } from '../server/games.js'
export const data = (bytes, mime = 'text/javascript') =>
  'data:' + mime + ';base64,' + Buffer.from(bytes).toString('base64')
const binary = (path) => read(path).toString('base64')
const core = data(read('node_modules/three/build/three.core.min.js'))
const three = data(
  read('node_modules/three/build/three.module.min.js', 'utf8').replaceAll('./three.core.min.js', core),
)
const wardrobe = data(read('public/wardrobe.js'))
const company = data(read('public/cast.js', 'utf8').replace('./wardrobe.js', wardrobe))
const world = read('public/world.js', 'utf8')
const decode = world.slice(world.indexOf('const kit = {}'), world.indexOf('function model('))
const roll = residents.map((r) => ({
  name: r.name,
  hint: r.hint,
  game: games[r.game].name,
  ...setting(roomAt(r.x, r.z).id),
}))
export const bundle = `import * as T from "${three}"
import { createCompany,patrol } from "${company}"
${decode}
const bin=source=>Uint8Array.from(atob(source),c=>c.charCodeAt(0)).buffer
const loadMesh=()=>decodeKit(bin("${binary('public/materials/atelier.bin')}"))
const shadows=()=>bin("${binary('public/materials/cast-ao.bin')}")
const texture="${data(read('public/materials/velvetNR.webp'), 'image/webp')}"
const roll=${JSON.stringify(roll).replaceAll('<', '\\u003c')}
`
