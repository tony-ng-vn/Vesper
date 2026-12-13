// Exercise the same room and capture code as the browser. Interrupt every
// draw in turn, including the reflected view and the final display pass.
// A failed frame must not change the next one or lose the hand of cards.
import assert from 'node:assert/strict'
import * as T from 'three'
import * as plan from '../public/plan.js'
import { coverTables } from '../public/baize.js'
import { worldSource } from '../studio/world-source.js'
import { makeRoomModel } from './room-model.js'

const source = worldSource(process.env.WORLD || 'public/world.js')
const arena = makeRoomModel({ coverTables })(plan.room('arena'))
const load = new Function(
  'T',
  'plan',
  'rendererStub',
  'arena',
  'navigator',
  'globalThis',
  `
    const { rooms,level }=plan
    const matchMedia=()=>({matches:true})
    ${source}
    oldRoom=plan.room('cards')
    built.arena=arena
    cam=new T.PerspectiveCamera(65,16/9,.045,95)
    cam.position.set(-2.5673,1.81,18.178)
    cam.rotation.set(-.12889,-.48551,0,'YXZ')
    cam.updateMatrixWorld()
    scene=new T.Scene()
    scene.add(arena)
    built.cards=new T.Group()
    renderer=rendererStub
    composeActors=()=>{}
    distantMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
    // A second arch, a third visible through it, an unopened fourth
    // and a room alongside the third. Insert them in reverse depth order.
    for(const id of ['vault','workshop','tunnel','prison']){
      const mesh=new T.Mesh(new T.BoxGeometry(),distantMaterial)
      mesh.visible=id!=='vault'
      distant.set(id,mesh)
      scene.add(mesh)
    }
    return {
      scene, cam, distant, distantMaterial,
      frame(multisample) {
        software=!multisample
        reflectedWorld(true)
        photograph(true)
      },
      light() {return [rawLight.value,mirrorPass.value]},
    }
  `,
)

const table = arena.children.find((m) => m.userData.table?.id === 'crown' && m.userData.low)
const size = arena.children.length
let count = 0
for (const [memory, multisample] of [
  [8, false],
  [8, true],
  [2, false],
]) {
  let bound = null,
    opacity = 0.37,
    attempt,
    ranges,
    openings,
    stop
  const clear = new T.Color(0x562c15)
  const interrupted = new Error('interrupted raster')
  const renderer = {
    extensions: { has: () => true },
    autoClear: true,
    setRenderTarget(value) {
      bound = value
    },
    getDrawingBufferSize(out) {
      return out.set(960, 540)
    },
    setClearColor(value, alpha) {
      clear.set(value)
      opacity = alpha
    },
    getClearColor(out) {
      return out.copy(clear)
    },
    getClearAlpha() {
      return opacity
    },
    render(object, lens) {
      if (attempt.length === stop) throw interrupted
      const rect = bound.viewport
      assert.ok(
        rect.x >= 0 && rect.y >= 0 && rect.x + rect.z <= bound.width && rect.y + rect.w <= bound.height,
      )
      // The display pass can have a different depth range. Any perspective
      // crop must agree with the real camera about near and far surfaces.
      if (lens.isPerspectiveCamera) {
        const p = lens.projectionMatrix.elements
        const q = film.cam.projectionMatrix.elements
        for (const i of [2, 6, 10, 14]) assert.equal(p[i], q[i])
      }
      for (const [id, mesh] of film.distant) {
        if (object === mesh) {
          assert.equal(mesh.material, film.distantMaterial)
          assert.equal(this.autoClear, openings.length === 0)
          openings.push(id)
        }
        if (object === film.scene && lens === film.cam) {
          assert.equal(mesh.material !== film.distantMaterial, openings.includes(id))
          if (id === 'tunnel' && openings.includes(id)) {
            assert.equal(mesh.material, film.distant.get('prison').material)
          }
        }
      }
      if (object === table || (object === film.scene && lens === film.cam)) {
        const { start, count } = table.geometry.drawRange
        ranges.push([start, Math.min(start + count, table.geometry.index.count)])
      }
      attempt.push([object.id, rect.toArray(), lens.projectionMatrix.toArray()])
    },
  }
  const device = { deviceMemory: memory }
  const film = load(T, plan, renderer, arena, device, { navigator: device })
  const before = []
  film.scene.traverse((item) => {
    if (item.isMesh)
      before.push([
        item,
        item.material,
        item.geometry,
        item.visible,
        item.frustumCulled,
        { ...item.geometry.drawRange },
      ])
  })
  const capture = (fault = -1) => {
    stop = fault
    attempt = []
    ranges = []
    openings = []
    if (fault < 0) {
      film.frame(multisample)
      assert.deepEqual(openings, memory > 2 && !multisample ? ['prison', 'tunnel'] : [])
    } else
      assert.throws(
        () => film.frame(multisample),
        (e) => e === interrupted,
      )
    assert.equal(arena.children.length, size)
    assert.equal(bound, null, 'off-screen target still bound after draw ' + fault)
    assert.deepEqual(film.light(), [0, 0])
    assert.ok(renderer.autoClear && opacity === 0.37 && clear.getHex() === 0x562c15)
    for (const [item, material, geometry, visible, cull, range] of before) {
      assert.equal(item.visible, visible)
      assert.equal(item.frustumCulled, cull)
      assert.equal(item.geometry, geometry)
      assert.equal(item.material, material)
      assert.deepEqual(item.geometry.drawRange, range)
    }
    return attempt
  }
  const complete = (indices) => {
    const drawn = new Uint8Array(indices / 3)
    for (const [a, b] of ranges) {
      assert.ok(a % 3 === 0 && b % 3 === 0 && a >= 0 && b <= indices)
      for (let i = a; i < b; i += 3) drawn[i / 3]++
    }
    assert.ok(
      drawn.every((n) => n === 1),
      'missing or duplicated table triangles',
    )
  }
  const reference = capture()
  complete(table.geometry.index.count)
  assert.ok(reference.length >= 3)
  for (let i = 0; i < reference.length; i++) {
    capture(i)
    assert.deepEqual(capture(), reference)
    count++
  }
  // Keep alternating visible runs or just the first or final few
  // triangles. The room and close camera must share the live stream.
  const g = table.geometry,
    copy = g.index.array.slice()
  const range = { ...g.drawRange }
  for (const keep of [(i) => i % 17 < 5, (i) => i < 12, (i) => i > copy.length / 3 - 12]) {
    const visible = copy.filter((_, i) => keep(Math.floor(i / 3)))
    g.index.array.set(visible)
    g.setDrawRange(0, visible.length)
    ranges = []
    attempt = []
    openings = []
    film.frame(multisample)
    complete(visible.length)
    assert.deepEqual(g.drawRange, { start: 0, count: visible.length })
  }
  g.index.array.set(copy)
  g.setDrawRange(range.start, range.count)
}
console.log('Recovered the room after', count, 'interrupted draws')
