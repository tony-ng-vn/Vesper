// Check the physical surfaces and the navigation envelope without a renderer.
// Use the production builder, including its local transforms and glazing.
import assert from 'node:assert/strict'
import * as T from 'three'
import { palace, fountains, envelope } from '../public/palace.js'
import { drawknobs } from '../public/organ.js'
import { createCanvas } from '@napi-rs/canvas'
import { rooms, clear, route, tables, traversable } from '../public/plan.js'

const V = T.Vector3
const atlas = [], ink = []
const make = id => {
  const room = rooms.find(r => r.id === id)
  const objects = [], banners = [], panes = [], markers = []
  const tex = { banner: {} }
  const placement = new T.Matrix4()
  const reset = () => placement.identity()
  const place = (x, z, yaw, y = 0) => placement.makeRotationY(yaw).setPosition(x, y, z)
  const cube = new T.BoxGeometry(), sphere = new T.SphereGeometry(1, 8, 6)
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide })
  function add(g, x, y, z, w, h, d, color, type, rx = 0, ry = 0, rz = 0) {
    const m = new T.Mesh(g, material)
    m.matrixWorld.makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
      .scale(new V(w, h, d)).setPosition(x, y, z).premultiply(placement)
    if (!g.boundingBox) g.computeBoundingBox()
    m.bounds = g.boundingBox.clone().applyMatrix4(m.matrixWorld)
    m.structural = type === 3 ||
      (Math.max(w, h, d) >= .36 && Math.max(w * h, w * d, h * d) >= .16)
    m.finish = type
    m.tint = color
    objects.push(m)
  }
  function box(x, y, z, w, h, d, color, t, rz, ry) {
    add(cube, x, y, z, w, h, d, color, t, 0, ry, rz)
  }
  function cyl(x, y, z, r, h, color, t, steps, taper = 1, rx, rz) {
    const g = new T.CylinderGeometry(taper, 1, 1, steps || 10)
    add(g, x, y, z, r, h, r, color, t, rx, 0, rz)
  }
  function ball(x, y, z, r, color, t, sy = 1) {
    add(sphere, x, y, z, r, r * sy, r, color, t)
  }
  const noop = () => {}
  const root = new T.Group()
  const glass = envelope(T, root, new T.Texture(), new T.Texture())
  const panel = glass.panel.bind(glass)
  glass.panel = (...args) => {
    panes.push(args[0])
    panel(...args)
  }
  palace({
    T, room, tex, box, cyl, ball, place, reset, add, glass,
    glow: noop, shadow: noop, ring: noop, sign: name => ({ name }),
    decal(image, x, y, z, w, h, angle, tint, alpha, halo, clip) {
      if (image && image === tex.firstLight)
        atlas.push({ image: image.image, centre: new V(x, y, z).applyMatrix4(placement), w, h, clip })
      if (image === tex.banner) banners.push({ x, y, z, w, h })
      if (image?.name) {
        const corners = []
        for (const u of [-.43, 0, .43]) for (const v of [-.34, 0, .34])
          corners.push(new V(x + u * w, y + v * h, z).applyMatrix4(placement))
        markers.push({ name: image.name, corners })
      }
    },
  })
  glass.finish()
  const leaves = root.children.find(m => m.geometry.attributes.luma)
  if (id === 'promenade') {
    assert.ok(leaves?.geometry.attributes.luma.count > 0)
    assert.ok(!leaves.material.defines.PROJECT_SUN, 'no-map fallback must be unshadowed')
  }
  const sheets = root.children.find(m => m.geometry.attributes.lightUV)
  assert.ok(sheets, 'glass pane coordinates are missing')
  assert.equal(sheets.geometry.attributes.lightUV.count, sheets.geometry.attributes.position.count)
  assert.ok(sheets.geometry.attributes.normal.array.every(Number.isFinite))
  for (const m of objects) assert.ok(m.matrixWorld.elements.every(Number.isFinite))
  return { objects, banners, panes, sheets, markers }
}

const garden = make('promenade')
globalThis.document = {
  createElement(tag) {
    assert.equal(tag, 'canvas')
    const canvas = createCanvas(1, 1)
    const c = canvas.getContext('2d')
    const draw = c.fillText.bind(c)
    c.fillText = (label, x, y, ...args) => {
      ink.push({ label, x, y })
      draw(label, x, y, ...args)
    }
    return canvas
  },
}
const hall = make('orangery')
delete globalThis.document
const hit = (objects, start, direction, length) =>
  new T.Raycaster(start, direction, 0, length).intersectObjects(objects, false).length > 0

// The old lip ended below the water. Sweep both the water plane and a
// clearance line 30 mm above it around the complete circumference.
const { fountain } = fountains(T, new T.Texture())
let freeboard = 0
for (const pool of fountain.children.slice(0, 2)) {
  const { x, y, z } = pool.position
  const rim = garden.objects.filter(m => m.bounds.distanceToPoint(new V(x, y, z - 72)) < 2.4)
  for (let j = 0; j < 96; j++) {
    const theta = Math.PI * (j + .31) / 48
    const radial = new V(Math.cos(theta), 0, Math.sin(theta))
    for (const rise of [0, .03]) {
      const start = new V(x, y + rise, z - 72).addScaledVector(radial, 1.81)
      assert.ok(hit(rim, start, radial, .176), 'open basin at ' + theta)
      freeboard++
    }
  }
}

// Both upward plumes leave their nozzle and break into spray above it.
const streams = fountain.children.find(m => m.geometry.attributes.rivulet)
const { position: water, rivulet } = streams.geometry.attributes
for (const side of [-1, 1]) {
  let low = Infinity, high = 0
  for (let i = 0; i < water.count; i++) {
    if (rivulet.getX(i) >= 0 || side * water.getX(i) <= 0) continue
    const radius = Math.hypot(water.getX(i) - side * 5.85, water.getZ(i) - 71.4)
    assert.ok(radius < .12)
    low = Math.min(low, water.getY(i))
    high = Math.max(high, water.getY(i))
  }
  assert.equal(low, 2.25)
  assert.ok(high > 3.8 && high < 4.01)
}

// Each side tower is behind its roof, with four distinct legs. No column
// can emerge from the middle of a glass roof panel.
const shafts = garden.objects.filter(({ bounds: b }) =>
  Math.abs(b.min.x) > 14 && b.min.y < 8.6 && b.max.y > 15.81 && b.max.y - b.min.y > 8 && b.max.z < -12)
assert.equal(shafts.length, 8)
assert.ok(shafts.every(m => m.bounds.max.z < -20.36))
for (const { bounds: b } of garden.objects) {
  if (b.min.z < -13.18 && b.max.z < -12 && Math.abs(b.min.x) > 11.79)
    assert.ok(b.min.y >= 7.85, 'tower inside occupied space at ' + b.getCenter(new V()).toArray())
}

// The small stage on the far lawn cannot intrude into the promenade.
const pavilion = garden.objects.filter(({ bounds: b, geometry: g }) =>
  g.type === 'CylinderGeometry' && Math.abs(b.max.y - 4.556) < .001 && b.min.y > 1.24)
assert.equal(pavilion.length, 8)
for (const support of pavilion) {
  const p = support.bounds.getCenter(new V())
  assert.ok(Math.abs(Math.hypot(p.x, p.z - 30.615) - 2.664) < .002)
}

// Conservative contact test, deliberately independent of mesh topology.
// An air gap between expanded AABBs means an unsupported assembly. Passing
// this is necessary, but is not proof of full surface contact.
for (const room of [garden, hall]) {
  const resting = new Set(), pending = new Set()
  for (const p of room.objects) (p.bounds.min.y < .036 ? resting : pending).add(p)
  for (const p of resting) {
    const bounds = p.bounds.clone().expandByScalar(.002)
    for (const q of pending) if (bounds.intersectsBox(q.bounds)) {
      pending.delete(q)
      resting.add(q)
    }
  }
  const loose = Array.from(pending, p => p.bounds.getCenter(new V()).toArray())
  assert.deepEqual(loose, [])
}

// Every main roof rib remains structural when small trim is removed for
// travel. Trace diagonally above the nave, away from the ridge purlin.
const ribs = hall.objects.filter(m => m.structural && m.bounds.max.y > 12 &&
  m.bounds.min.x < -7.5 && m.bounds.max.x > 7.5)
for (let j = -4; j <= 4; j++) for (const x of [-3.227, 3.227]) {
  const probe = new V(x, 14.121, j * 2.963)
  assert.ok(hit(ribs, probe, new V(0, 1, 0), .928), 'missing roof at ' + probe.toArray())
}

// The original short columns intersected a solid wall at the terrace edge.
// Check both the gaps and the continuous stonework between the corner piers.
const south = garden.objects.filter(m => m.bounds.max.z >= 10 && m.bounds.min.z <= 10.53)
let open = 0
for (let j = 0; j < 140; j++) {
  const x = -10.39 + .149 * j, direction = new V(0, 0, 1)
  const solid = y => hit(south, new V(x, y, 9.45), direction, 1.18)
  assert.ok(solid(.188) && solid(.915), 'broken terrace course at ' + x)
  if (!solid(.625)) open++
}
assert.ok(open > 45 && open < 116, 'baluster spacing ' + open)

// Check every elevated vertex against the true circular barrel. The outer
// roof rib extends 13 cm above the glazing. All of the silk and pipework
// must lie inside. The paired wall banners fit below the aisle eaves.
const point = new V()
// Count the full-length barrels, excluding the separate short mouth sleeves.
// Only the taller pipes rise above the spring line and need vault tests.
const barrels = hall.objects.filter(m => m.tint === 0xbebeba &&
  m.bounds.max.y - m.bounds.min.y > 1 && m.bounds.min.z < -8)
assert.equal(barrels.length, 7 * 13)
let canopy = 0, tallPipes = 0, top = 0
for (const m of hall.objects) {
  if (m.bounds.max.y < 7.81 || m.bounds.min.z > -8) continue
  const fabric = m.finish === 4
  const silver = m.tint === 0xbebeba
  if (silver) tallPipes++
  const a = m.geometry.attributes.position
  for (let i = 0; i < a.count; i++) {
    point.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld)
    if (point.y <= (fabric || silver ? 7.8 : 7.895)) continue
    const radius = Math.hypot(point.x, point.y - 7.8)
    const limit = fabric || silver ? 7.6 : 7.75
    assert.ok(radius < limit, 'roof penetration at ' + point.toArray())
    if (fabric) canopy++
    top = Math.max(top, radius)
  }
}
assert.ok(canopy > 1600 && tallPipes >= 68)
const sails = hall.banners.filter(({ z }) => z < -8)
assert.equal(sails.length, 2)
assert.ok(sails.every(({ y, h }) => y + h / 2 < 7.8))

// Check both directions of passage through the courtyard and organ gate.
// Include the transparent mesh. An opaque-only sweep can miss a glass wall.
const pieces = [...hall.objects, hall.sheets]
for (const x of [-1.78, 0, 1.78]) {
  for (const y of [.28, 1.81, 2.16]) {
    for (const sign of [-1, 1]) {
      const v = new V(x, y, sign * 12.94)
      assert.equal(hit(pieces, v, new V(0, 0, -sign), 25.88), false, 'blocked nave ' + v.toArray())
    }
  }
}
// A full two-manual compass remains intact while moving.
const bank = (tint, count) => hall.objects.filter(m => m.tint === tint && m.structural &&
  m.geometry.attributes.position.count === count * 24)
assert.equal(bank(0xead4a8, 72).length, 1)
assert.equal(bank(0x1d1411, 50).length, 1)

// The two jambs carry the actual registrations in the score. Test the ink
// sent to the canvas, the location of the tip and a player's line of sight.
const [spread, ...porcelain] = atlas
assert.equal(porcelain.length, 8)
assert.equal(Object.keys(drawknobs).length, porcelain.length)
assert.equal(spread.clip[2] * spread.image.width, 1024)
for (const [j, { division, rank, feet }] of Object.values(drawknobs).entries()) {
  const { image, centre, w, h, clip: [u, v, s, t] } = porcelain[j]
  assert.equal(image, spread.image)
  assert.equal(Math.sign(centre.x - spread.centre.x), j < 4 ? -1 : 1)
  if (j % 4) assert.ok(centre.y > porcelain[j - 1].centre.y)
  const inside = ink.filter(({ x, y }) =>
    x >= u * image.width && x < (u + s) * image.width &&
    y >= v * image.height && y < (v + t) * image.height)
  assert.deepEqual(inside.map(i => i.label.toLowerCase()), [division.toLowerCase(), rank, feet + '′'])
  const eye = new V(centre.x, 1.81, -8.74)
  assert.ok(clear(eye.x, eye.z + 48))
  for (const [dx, dy] of [[0, 0], [.44, 0], [-.44, 0], [0, .44], [0, -.44]]) {
    const p = centre.clone().add(new V(dx * w, dy * h, 0))
    assert.ok(hit(hall.objects, p, new V(0, 0, -1), .0011), 'detached ' + rank)
    const ray = p.clone().sub(eye), length = ray.length()
    assert.ok(!hit(hall.objects, eye, ray.normalize(), length), 'obscured ' + rank)
  }
}

// Check lettering against opaque architecture from a legal approach.
// A previous south gate sign was hidden behind its own arched soffit.
const approaches = new Map([
  ['SOUTH GARDENS', [0, 1.81, 1.264]],
  ['CARD SALON', [0, 1.81, -2.2]],
  ['Clock Court', [-3.79, 1.81, -.014]],
  ['The Mint', [3.79, 1.81, .014]],
])
for (const { name, corners } of hall.markers) {
  const eye = new V(...approaches.get(name))
  assert.ok(clear(eye.x, 48 + eye.z), 'invalid eye at ' + name)
  for (const point of corners) {
    const ray = point.clone().sub(eye)
    const distance = ray.length() - .008
    assert.equal(hit(hall.objects, eye, ray.normalize(), distance), false, 'obscured ' + name + ' ' + point.toArray())
  }
  approaches.delete(name)
}
assert.equal(approaches.size, 0)

// Both brass courses must meet at world z = 59.8 m.
for (const d of [-1, 1]) for (const x of [1.97, 2.043]) {
  const down = new V(0, -1, 0)
  assert.ok(hit(garden.objects, new V(x * d, .048, -12.194), down, .039))
  assert.ok(hit(hall.objects, new V(x * d, .048, 11.794), down, .039))
}
const guest = { x: 0, z: 80.8 }
assert.ok(clear(guest.x, guest.z))
const stops = [{ x: 0, z: 32 }, { x: -5.51, z: 39.42 }, ...tables.filter(t => t.room === 'orangery')]
for (const target of stops) {
  const path = route(guest, target, target.room ? 2.9 : .88)
  assert.ok(path.length, 'unreachable ' + JSON.stringify(target))
  let from = guest
  for (const to of path) {
    assert.ok(traversable(from, to) && traversable(to, from))
    from = to
  }
}
console.log({ freeboard, open, canopy, pipes: barrels.length, tallPipes, top, routes: stops.length })
