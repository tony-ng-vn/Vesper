// Check the tangent-frame construction used in the static light shader.
// Includes mirrored faces, near-polar directions and exact ties between axes.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { rooms, roomAt } from '../public/plan.js'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const source = readFileSync(process.env.WORLD || 'public/world.js', 'utf8')
const shape = source.replace(/\s+/g, '')
assert(shape.includes('vec2uv=vec2(dot(world,U),dot(world,V));'))
assert(shape.includes('vec3T=normalize(U-n*dot(n,U));'))
assert(shape.includes('B*=sign(dot(B,V));'))
assert(shape.includes('vec2floorUV=vec2(.5+p.x/24.,.5-p.z/24.);'))

const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1)
const frame = (n) => {
  const x = Math.abs(n.x),
    y = Math.abs(n.y),
    z = Math.abs(n.z)
  const top = y >= Math.max(x, z)
  const U = !top && x > z ? Z : X,
    V = top ? Z : Y
  const tangent = U.clone().addScaledVector(n, -n.dot(U)).normalize()
  const bitangent = new Vector3().crossVectors(n, tangent)
  bitangent.multiplyScalar(Math.sign(bitangent.dot(V)))
  return { U, V, tangent, bitangent }
}
let count = 0,
  worst = 0,
  wrong = 0
function check(n) {
  const { U, V, tangent, bitangent } = frame(n)
  worst = Math.max(
    worst,
    Math.abs(n.dot(tangent)),
    Math.abs(n.dot(bitangent)),
    Math.abs(tangent.dot(bitangent)),
    Math.abs(tangent.lengthSq() - 1),
    Math.abs(bitangent.lengthSq() - 1),
  )
  if (tangent.dot(U) <= 0 || bitangent.dot(V) <= 0) wrong++
  count++
}
for (const x of [-1, 0, 1])
  for (const y of [-1, 0, 1])
    for (const z of [-1, 0, 1]) if (x || y || z) check(new Vector3(x, y, z).normalize())
for (let i = 0; i < 65536; i++) {
  const y = 1 - (2 * i + 1) / 65536,
    l = Math.sqrt(1 - y * y),
    angle = i * Math.PI * (3 - Math.sqrt(5))
  check(new Vector3(l * Math.sin(angle), y, l * Math.cos(angle)))
}
assert(worst < 1e-12)
assert.equal(wrong, 0)
// Every wall and floor face on either side of a threshold samples the same
// point of its material. Only the local lighting and trim are room-specific.
let joints = 0
for (const r of rooms)
  for (const axis of [X, Z]) {
    const center = new Vector3(r.x, 0, r.z)
    const next = center.clone().addScaledVector(axis, 24)
    if (!roomAt(next.x, next.z)) continue
    for (const normal of [X, Y, Z])
      for (const h of [0, 1.81, 3.7, 4.78]) {
        const { U, V } = frame(normal)
        const a = center.clone().addScaledVector(axis, 12).addScaledVector(Y, h)
        const b = next.clone().addScaledVector(axis, -12).addScaledVector(Y, h)
        assert.equal(a.dot(U), b.dot(U))
        assert.equal(a.dot(V), b.dot(V))
      }
    joints++
  }
assert(joints > 25)
const channels = {}
for (const name of ['ashlar', 'bronze', 'velvet', 'tiles']) {
  const img = await loadImage('public/materials/' + name + 'NR.webp')
  const c = createCanvas(img.width, img.height).getContext('2d')
  c.drawImage(img, 0, 0)
  const { data } = c.getImageData(0, 0, img.width, img.height)
  const n = data.length / 4
  let x = 0,
    y = 0,
    z = 0,
    strong = 0
  for (let i = 0; i < data.length; i += 4) {
    const u = data[i] / 127.5 - 1,
      v = data[i + 1] / 127.5 - 1
    x += u
    y += v
    z += data[i + 2] / 255
    if (u * u + v * v > 1) strong++
  }
  assert(Math.abs(x / n) < 0.01 && Math.abs(y / n) < 0.01, name + ' tangent bias')
  assert(z / n > 0.35 && z / n < 0.98, name + ' roughness')
  assert(strong / n < 0.001, name + ' invalid normals')
  channels[name] = [x / n, y / n, z / n].map((v) => +v.toFixed(5))
}
console.log('Material frames passed', { count, worst, wrong, joints, channels })
