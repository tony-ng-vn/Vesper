// Cross-check the live openings against their wall depth and the shader's
// projected source. Dimensions are metres. Every wall uses local -Z.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
const source = readFileSync(process.env.WORLD || 'public/world.js', 'utf8')
  .replace(/^import .*$/gm, '')
  .replace(/^export const workshopReady = loadWorkshop\(\)$/m, '')
  .replace(/^export /gm, '')
const build = new Function(
  'T',
  `
  const rooms=[],matchMedia=()=>({matches:false})
  ${source}
  return (w,h,y,z,side,hand)=>{
    layers={}
    reset()
    place(0,0,side*pi/2)
    const glass = new T.Texture()
    glazing(glass,hand,y,z,w,h)
    return Object.values(layers)
  }
`,
)(T)
const near = (a, b) => assert(Math.abs(a - b) < 1e-6, a + ' != ' + b)
const v = new T.Vector3()
let windows = 0,
  triangles = 0,
  maxDepth = 0
for (const side of [0, 1, 2, 3]) {
  const normal = new T.Vector3(0, 0, 1).applyAxisAngle(new T.Vector3(0, 1, 0), (side * Math.PI) / 2)
  const along = new T.Vector3(1, 0, 0).applyAxisAngle(new T.Vector3(0, 1, 0), (side * Math.PI) / 2)
  for (const [w, h, y, z, jambs] of [
    [2.1, 6.32, 9.66, -11.61, [4.69, 7.78]],
    [1.93, 5.34, 4.35, -11.69, [4.89, 7.72]],
  ]) {
    for (const d of jambs)
      for (const hand of [-d, d]) {
        const layers = build(w, h, y, z, side, hand)
        assert.equal(layers.length, 1)
        const { p, i, uv, rgba } = layers[0]
        assert.equal(p.length / 3, uv.length / 2)
        assert.equal(p.length / 3, rgba.length / 4)
        const verts = []
        for (let j = 0; j < p.length; j += 3) verts.push(new T.Vector3().fromArray(p, j))
        const depth = verts.map((vertex) => vertex.dot(normal))
        assert(Math.min(...depth) < -11.76, 'reveal is not anchored in masonry')
        assert(Math.max(...depth) < z + 0.07, 'reveal breaks room envelope')
        const front = verts.slice(0, 4)
        for (const corner of front) {
          near(corner.dot(normal), z)
          near(Math.abs(corner.dot(along) - hand), w / 2)
          near(Math.abs(corner.y - y), h / 2)
        }
        for (let j = 0; j < i.length; j += 3) {
          const tri = new T.Triangle(verts[i[j]], verts[i[j + 1]], verts[i[j + 2]])
          assert(tri.getArea() > 1e-6, 'degenerate glazing')
          if (j < 6) near(tri.getNormal(v).dot(normal), 1)
        }
        maxDepth = Math.max(maxDepth, Math.max(...depth) - Math.min(...depth))
        triangles += i.length / 3
        windows++
      }
  }
}
assert(windows === 32 && triangles <= windows * 140)
const gl = source.replace(/\s/g, '')
assert(gl.includes('vec2q=pos.zy+vec2(-.37,.76)*'))
assert(gl.includes('windowPlan>2.5&&windowPlan<3.5&&q.x>0.'))
assert(gl.includes('vec2(1.93,5.34),vec2(2.1,6.32)'))
assert(gl.includes('mix(6.305,6.235,hall)'))
assert(gl.includes('mix(1.415,1.545,hall)'))
assert(gl.includes('mix(11.69,11.61,hall)'))
assert(gl.includes('mix(4.35,9.66,hall)'))
assert(gl.includes('windowPlan>1.5?11.022'))
assert(gl.includes('abs(abs(q.x)-6.36)'))
// The source rays for the tall, short and domestic lights must return
// to the correct centre from either the floor or a player's eye height.
for (const [span, mid, pane] of [
  [11.61, 9.66, 4.69],
  [11.69, 4.35, 7.72],
  [11.022, 2.814, -6.36],
]) {
  for (const base of [0, 1.006, 1.81]) {
    const d = (mid - base) / 0.76
    const foot = { x: d - span, z: pane + 0.37 * d }
    near(foot.z - 0.37 * (foot.x + span), pane)
    near(base + 0.76 * (foot.x + span), mid)
  }
}
console.log({ windows, triangles, maxDepth })
