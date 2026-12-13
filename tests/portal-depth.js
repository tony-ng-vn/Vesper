// CPU depth oracle for the doorway between the Card Salon and Grand Arena.
// WORLD may point to another unbundled world.js, CONTROL to an earlier copy.
// Uses the production visibility ranges, kit and wall assembly. Ignores the
// fill of transparent textures, moving characters and instance-only chairs.
// Static surfaces hidden by transparent decals can be counted here too.
import { worldSource } from '../studio/world-source.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import * as plan from '../public/plan.js'
import { seatsAt } from '../public/life.js'
import { furnish } from '../public/furnish.js'
import * as palaceKit from '../public/palace.js'

const files = ['atelier', 'watch'].map(
  (name) => Uint8Array.from(readFileSync('public/materials/' + name + '.bin')).buffer,
)
function load(file) {
  const source = worldSource(file)
  return new Function(
    'T',
    'plan',
    'seatsAt',
    'furnish',
    'palaceKit',
    'files',
    `
   const { roomAt, rooms, tables, level, distance } = plan
   const { palace, envelope, fountains } = palaceKit
   const matchMedia=()=>({matches:true}), sign=()=>new T.Texture()
   ${source}
   for (const file of files) decodeKit(file)
   scene = new T.Scene()
   cast = new T.Scene()
   tex = new Proxy({}, {get:(textures,name)=>textures[name]??=new T.Texture()})
   cam = new T.PerspectiveCamera(65, 640/360, .045, 95)
   sampler = {load:()=>new T.Texture()}
   // Skip loading lighting files. This test only inspects the input geometry.
   bouncedLight=async()=>{}
   illuminate=async()=>{}
   return {
     cam, tex, scene, built,
     setView(x,z,yaw,pitch) {
       Object.assign(me,{x,z,yaw,pitch})
       cam.position.set(x,level(x,z)+1.81,z)
       cam.rotation.set(pitch,yaw,0,'YXZ')
       oldRoom=roomAt(x,z)
       visibleRooms(oldRoom,true)
       cam.updateMatrixWorld(true)
       scene.updateMatrixWorld(true)
     },
     wallBoxes(id,side) {
       const r = room = plan.room(id)
       high = r.id === 'arena'
       cold = false
       domestic = ['home','dorm','kitchen'].includes(r.id)
       quick = compact = false
       root = new T.Group()
       root.position.set(r.x, r.v <= -2 ? -3.6 : 0, r.z)
       layers={}
       reset()
       startMesh()
       // Local coordinates use -Z as the outward axis for every wall.
       const blocks=[], emit=box
       box=(x,y,z,w,h,d,c,t=0,rz=0,ry=0)=>{
         if (z < -10 && Math.abs(x)<=12) blocks.push([x,y,z,w,h,d,rz,ry])
       }
       try { wall(side) } finally { box=emit }
       return blocks
     },
   }
 `,
  )(T, plan, seatsAt, furnish, palaceKit, files)
}
const x = -1.9,
  z = 17.58,
  pitch = -0.19
function test(w, yaw) {
  w.setView(x, z, yaw, pitch)
  const { cam, scene, tex } = w
  const names = {}
  for (const [id, g] of Object.entries(w.built)) g.children.forEach((obj) => (names[obj.id] = id))
  const m = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  const W = 640,
    H = 360,
    N = W * H
  const K = new Uint16Array(N),
    B = new Uint16Array(N),
    D = new Float64Array(N).fill(1),
    E = new Float64Array(N).fill(1)
  const k = 1 << 24
  let clockId
  // Rasterize the nearest two front faces under every pixel centre.
  // Ignore triangles crossing the lens and ordinary clipping planes. Only
  // samples shared by *both rooms* are compared below.
  const v = new T.Vector3()
  scene.traverseVisible((obj) => {
    if (!obj.geometry || obj.isInstancedMesh) return
    if (obj.material.uniforms?.surface?.value === tex.clock) clockId = obj.id
    else if (obj.material.transparent) return
    const g = obj.geometry
    if (!g.index) return
    const world = m.clone().multiply(obj.matrixWorld)
    const p = g.attributes.position.array,
      t = g.index.array,
      limit = Math.min(g.drawRange.count, t.length)
    const lx = new Float64Array(p.length)
    for (let i = 0; i < p.length; i += 3) {
      v.fromArray(p, i).applyMatrix4(world)
      lx[i] = (W * (v.x + 1)) / 2 - 0.5
      lx[i + 1] = (H * (1 - v.y)) / 2 - 0.5
      lx[i + 2] = (v.z + 1) / 2
    }
    for (let i = 0; i < limit; i += 3) {
      const a = 3 * t[i],
        b = 3 * t[i + 1],
        c = 3 * t[i + 2]
      const ax = lx[a],
        ay = lx[a + 1],
        az = lx[a + 2],
        bx = lx[b],
        by = lx[b + 1],
        bz = lx[b + 2],
        cx = lx[c],
        cy = lx[c + 1],
        cz = lx[c + 2]
      if (az >= 1 || bz >= 1 || cz >= 1 || az <= 0 || bz <= 0 || cz <= 0) continue
      const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
        right = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx)))
      const top = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
        bottom = Math.min(H - 1, Math.floor(Math.max(ay, by, cy)))
      if (right < left || bottom < top) continue
      let den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
      if (den >= 0) continue
      for (let y = top; y <= bottom; y++)
        for (let x = left; x <= right; x++) {
          const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den
          const q = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den
          if (u < 0 || q < 0 || u + q > 1) continue
          const dep = az * u + bz * q + cz * (1 - u - q)
          const j = x + y * W
          if (dep <= D[j]) {
            E[j] = D[j]
            B[j] = K[j]
            D[j] = dep
            K[j] = obj.id
          } else if (dep < E[j]) {
            E[j] = dep
            B[j] = obj.id
          }
        }
    }
  })
  const clock = []
  let exact = 0,
    close = 0
  for (let i = 0; i < N; i++) {
    if (!B[i]) continue
    const delta = k * (E[i] - D[i])
    if (K[i] === clockId) clock.push(delta)
    if (delta >= 2.5) continue
    const pair = [names[K[i]], names[B[i]]].sort().join('/')

    if (pair === 'arena/cards') {
      close++
      if (delta < 0.001) exact++
    }
  }
  clock.sort((a, b) => a - b)
  return { yaw, exact, close, clockSamples: clock.length, clearance: +clock[0].toFixed(2) }
}
const current = load(process.env.WORLD || 'public/world.js')
const control = process.env.CONTROL ? load(process.env.CONTROL) : null
const eps = 1e-7
const near = (a, b) => Math.abs(a - b) < eps
const regular = (r) => r && r.id !== 'promenade' && r.id !== 'orangery'
const domestic = (r) => ['home', 'kitchen', 'dorm'].includes(r.id)
const edge = (b) => b[2] - b[5] / 2
const skin = (b) => b[2] + b[5] / 2
let pairs = 0,
  exterior = 0,
  stairs = 0,
  straight = 0,
  stone = 0,
  wood = 0,
  changed = 0
for (const r of plan.rooms.filter(regular))
  for (let s = 0; s < 4; s++) {
    const x = r.x - 24 * Math.round(Math.sin((s * Math.PI) / 2))
    const z = r.z - 24 * Math.round(Math.cos((s * Math.PI) / 2))
    const adjacent = plan.roomAt(x, z)
    const shared = regular(adjacent)
    const profile = current.wallBoxes(r.id, s)
    const prev = control?.wallBoxes(r.id, s)
    const id = r.id + ' ' + s
    if (prev) {
      assert.equal(prev.length, profile.length, id + ' primitive count')
      for (let i = 0; i < prev.length; i++) {
        const old = prev[i],
          b = profile[i]
        for (const field of [0, 1, 3, 4, 6, 7])
          assert.equal(old[field], b[field], id + ' unmoved opening')
        assert.ok(near(skin(old), skin(b)), id + ' interior face changed')
        if (!near(edge(old), edge(b))) {
          assert.ok(shared, id + ' exterior moved')
          assert.ok(edge(old) < -12 && near(edge(b), -12), id + ' seam error')
          changed++
        }
      }
    }
    const piers = profile.filter((b) => near(Math.abs(b[0]), 7.23) && near(b[3], 9.5) && b[4] > 5)
    assert.equal(piers.length, 2, id)
    const roof = r.id === 'arena' ? 14 : domestic(r) ? 5.6 : 8
    for (const b of piers) {
      assert.ok(near(b[1] * 2, roof) && near(b[4], roof), id + ' full-height pier')
      assert.ok(near(b[6], 0) && near(b[7], 0), id + ' rotated pier')
      assert.ok(near(skin(b), -11.76), id + ' interior face')
      assert.ok(near(edge(b), shared ? -12 : -12.24), id + ' outer face')
    }
    // Locate the central lintel by its span at the roofline. A 5 m slab
    // overlaps each pier by 20 mm and used to pass this check.
    const headers = profile.filter(([x, y, , w, h]) => Math.abs(x) < w / 2 && near(y + h / 2, roof))
    if (r.v === -2 && s === 2) assert.equal(headers.length, 0, id + ' lower landing must be open')
    else {
      assert.equal(headers.length, 1, id + ' header count')
      const header = headers[0]
      const [left, right] = piers.sort((a, b) => a[0] - b[0])
      const [cx, cy, , width, height, , rz, ry] = header
      assert.ok(near(rz, 0) && near(ry, 0), id + ' rotated header')
      assert.ok(near(cy - height / 2, 4.78), id + ' header clearance')
      assert.ok(near(width, 4.96), id + ' header width')
      assert.ok(near(cx - width / 2, left[0] + left[3] / 2), id + ' left header joint')
      assert.ok(near(cx + width / 2, right[0] - right[3] / 2), id + ' right header joint')
      assert.ok(near(skin(header), -11.76), id + ' header front')
      if (shared && r.v === -1 && adjacent.v === -2) {
        assert.ok(near(edge(header), -12.24), id + ' exposed upper landing')
        stairs++
      } else assert.ok(near(edge(header), shared ? -12 : -12.24), id + ' header depth')
    }
    if (!shared) {
      exterior++
      continue
    }
    pairs++
    if (domestic(r) !== domestic(adjacent)) continue
    if (domestic(r)) {
      const jambs = profile.filter(
        (b) => (near(b[3], 0.261) && near(b[4], 4.86)) || (near(b[3], 5.37) && near(b[4], 0.31)),
      )
      assert.equal(jambs.length, 3, id + ' paired timber joints')
      for (const b of jambs) assert.ok(near(edge(b), -12), id + ' timber extension')
      wood++
    } else {
      const wedge = profile.filter((b) => near(b[3], 0.36) && b[4] > 0.4 && near(b[5], 0.76))
      assert.equal(wedge.length, 20, id + ' paired vault')
      for (const b of wedge) assert.ok(near(edge(b), -12) && near(skin(b), -11.24), id + ' arch soffit')
      stone++
    }
    straight++
  }
console.log('Wall profiles', { pairs, exterior, stairs, straight, stone, wood, changed })
for (const yaw of [-0.42, -0.37, -0.18, 0, -0.53, -0.72]) {
  const result = test(current, yaw)
  const before = control && test(control, yaw)
  console.log('Card Salon', { ...result, oldExact: before?.exact, oldClose: before?.close })
  // Intersecting independent mouldings can legitimately approach within
  // two depth units along a single edge. A coplanar slab cannot.
  assert.ok(result.exact < 3 && result.close < 12, 'coplanar entrance surfaces at yaw ' + yaw)
  assert.ok(result.clockSamples > 3500 && result.clearance > 20, 'clock face occlusion or clearance')
  if (before) assert.equal(result.clockSamples, before.clockSamples, 'clock face was displaced')
}
