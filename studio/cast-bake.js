// Bake contact shadows on a neutral pose for each actual garment mesh.
// PYTHON=/path/to/python node studio/cast-bake.js
import { readFileSync as read, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import * as T from 'three'
import { createCompany } from '../public/cast.js'

const file = read('public/world.js', 'utf8')
const decoder = file.slice(file.indexOf('const kit = {}'), file.indexOf('function model('))
const kit = new Function('T', 'b', decoder + ';decodeKit(b);return kit;')(
  T,
  Uint8Array.from(read('public/materials/atelier.bin')).buffer,
)
const room = { id: 'arena' },
  figures = new Map()
const company = createCompany(
  T,
  kit,
  { velvetNR: { value: null } },
  { value: null },
  new T.Scene(),
  figures,
  () => 0,
  () => room,
)
const parts = []
for (let key = 0; key < 16; key++) {
  const cut = key % 4
  const guest = key >= 8 ? { x: 0, z: 0, yaw: -Math.PI } : null
  company.actor(key, cut, guest)
  const f = figures.get(key)
  company.animate({ x: 0, z: key & 4 ? 2 : 8 }, room, 0.1, 0, true, false)
  const g = f.body.geometry
  const { position, normal, seam } = g.attributes
  const joints = Array.from({ length: 16 }, (_, i) => new T.Matrix4().fromArray(f.bone.packed, i * 16))
  const points = new Float32Array(position.count * 6)
  const a = new T.Vector3(),
    b = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    const l = joints[seam.getX(i)],
      r = joints[seam.getY(i)],
      t = seam.getZ(i) / 255
    a.fromBufferAttribute(position, i)
    b.copy(a)
    a.applyMatrix4(l)
      .lerp(b.applyMatrix4(r), t)
      .toArray(points, 6 * i)
    a.fromBufferAttribute(normal, i)
    b.copy(a)
    a.transformDirection(l)
      .lerp(b.transformDirection(r), t)
      .normalize()
      .toArray(points, 6 * i + 3)
  }
  const header = new Uint32Array([g.userData.signature, position.count, g.index.count])
  parts.push(Buffer.from(header.buffer), Buffer.from(points.buffer), Buffer.from(g.index.array.buffer))
  company.remove(key, f)
}
const result = spawnSync(process.env.PYTHON || 'python3', ['studio/cast-bake.py'], {
  input: Buffer.concat(parts),
  maxBuffer: 1024 * 1024,
  env: { ...process.env, OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '1' },
})
if (result.error) throw result.error
if (result.status !== 0) throw Error(result.stderr.toString())
const fileName = process.argv[2] || 'public/materials/cast-ao.bin'
writeFileSync(fileName, result.stdout)
console.log(fileName, result.stdout.length, 'bytes')
