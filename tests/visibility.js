// Run with node tests/visibility.js. WORLD may point to a candidate world.js.
// Exercise the production room, seat and reflection passes without a browser.
// The oracle is a set of named sightlines, independent of the culling math.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'

const source = readFileSync(process.env.WORLD || 'public/world.js', 'utf8')
  .replace(/^export const workshopReady = loadWorkshop\(\)$/m, '')
  .replace(/^export /gm, '')
  .replace(/^import .*$/gm, '')
const load = new Function(
  'T',
  'rooms',
  'rendererStub',
  `
  const matchMedia = () => ({matches:true})
  const level = () => 0
  const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
  ${source}
  cam = new T.PerspectiveCamera(70, 1.6, .045, 95)
  scene = new T.Scene()
  renderer = rendererStub
  sampler = {}
  oldRoom = rooms[0]
  for (const r of rooms) {
    const group = built[r.id] = new T.Group()
    group.name = r.id
    group.position.set(r.x,0,r.z)
    scene.add(group)
  }
  return {
    built,
    mesh(group, structure, trim) {
      root = group
      reset()
      startMesh()
      batch.trim = []
      add(structure,0,0,0,1,1,1,0xffffff)
      add(trim,0,0,0,.25,.25,.25,0xffffff)
      finishMesh(new T.MeshBasicMaterial(),1)
      return root.children.at(-1)
    },
    visit(yaw, motion, speed, offset) {
      Object.assign(me, {x:oldRoom.x+offset.x,z:oldRoom.z+offset.z,yaw})
      cam.position.set(me.x,2,me.z)
      cam.rotation.set(-Math.PI/9,yaw,0,'YXZ')
      inMotion = motion
      quality = speed ? 'speed' : 'auto'
      visibleRooms(oldRoom, true)
      reflectedWorld(!motion && !speed)
    },
  }
`,
)

let views = 0,
  mirrors = 0,
  checked = 0
const up = new T.Vector3(0, 1, 0)
function exercise(yaw, garden) {
  const facing = (side, y, depth) => new T.Vector3(side, y, -depth).applyAxisAngle(up, yaw)
  const { x, z } = facing(0, 0, 1)
  const here = { id: garden ? 'promenade' : 'home', x: 24, z: 24, u: 1, v: 1 }
  const du = Math.round(x),
    dv = Math.round(z)
  const next = {
    id: 'across',
    x: 24 + 24 * du,
    z: 24 + 24 * dv,
    u: 1 + du,
    v: 1 + dv,
  }
  let inspectMirror
  const { built, mesh, visit } = load(T, [here, next], {
    setRenderTarget() {},
    getDrawingBufferSize: (v) => v.set(1280, 720),
    render() {
      mirrors++
      inspectMirror()
    },
  })
  const local = built[here.id],
    across = built[next.id]
  const offset = (group) => local.position.clone().sub(group.position)

  // Camera at two metres, looking down 20 degrees. At six metres the
  // upper limits are 3.61 m direct, 6.57 m mirrored and 7.72 m in the pool.
  // A ray through (5,16) misses the doorway. One through (5,24) clears it.
  const markers = {
    front: [0, 2, 6],
    rear: [0, 2, -6],
    floor: [0, 4.7, 6],
    pool: [0, 7.1, 6],
    high: [0, 9, 6],
    side: [10, 2, 1],
    centre: [0, 2, 16],
    far: [5, 2, 24],
    blocked: [5, 2, 16],
    lip: [4, 2, 12.05],
  }
  function fixture(group, structure, trim, wide = false) {
    // Distinct indices for every triangle. End each section with a short
    // chunk so neither the trim offset nor the last span is a multiple of 96.
    const Index = wide ? Uint32Array : Uint16Array
    const indices = [],
      spans = []
    let base = 0
    function section(names, detail) {
      // Push the larger stream past the first 16-bit vertex range.
      const positions = Array(wide && !detail ? 65536 * 3 : 0).fill(0)
      const localIndices = []
      for (let i = 0; i < 24; i++) {
        const name = names[i % names.length]
        const p = facing(...markers[name]).add(offset(group))
        const start = indices.length
        for (let j = 0; j < (i === 23 ? 7 : 32); j++) {
          const v = positions.length / 3
          positions.push(p.x, p.y, p.z, p.x + 0.01, p.y, p.z, p.x, p.y + 0.01, p.z)
          localIndices.push(v + 1, v + 2, v)
          indices.push(base + v + 1, base + v + 2, base + v)
        }
        spans.push({ name, start, end: indices.length, detail })
      }
      base += positions.length / 3
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(positions.length), 3))
      g.setIndex(localIndices)
      // The room builder scales these back down and sends them to the trim suffix.
      if (detail) g.scale(4, 4, 4)
      return g
    }
    const obj = mesh(group, section(structure, false), section(trim, true))
    const geo = obj.geometry
    assert.ok(obj.userData.chunks, 'large static batch skipped compaction')
    assert.equal(geo.userData.primary, spans[23].end)
    geo.computeBoundingBox()
    obj.userData.bounds = geo.boundingBox.clone().translate(group.position)
    const original = new Index(indices),
      uploaded = original.slice()
    assert.deepEqual(geo.index.array, original, 'room builder changed index order')
    let version = geo.index.version
    return (allowed, details, repeat = false) => {
      const { index, drawRange } = geo
      if (repeat) assert.equal(index.version, version, 'stationary batch re-uploaded')
      // Simulate an existing GPU buffer. A correct CPU prefix alone cannot
      // catch a missed needsUpdate or an upload range that starts too late.
      if (index.version !== version) {
        if (!index.updateRanges.length) uploaded.set(index.array)
        for (const { start, count } of index.updateRanges)
          uploaded.set(index.array.subarray(start, start + count), start)
        index.clearUpdateRanges()
        version = index.version
      }
      if (obj.userData.chunks.source)
        assert.deepEqual(obj.userData.chunks.source, original, 'source index stream mutated')
      let n = 0
      for (const { name, start, end, detail } of spans) {
        if (!(detail ? details : allowed).includes(name)) continue
        const expected = original.subarray(start, end)
        const stop = n + expected.length
        assert.deepEqual(index.array.subarray(n, stop), expected, 'CPU indices ' + name)
        assert.deepEqual(uploaded.subarray(n, stop), expected, 'uploaded indices ' + name)
        checked += expected.length
        n = stop
      }
      assert.equal(drawRange.start, 0)
      assert.equal(group.visible && obj.visible ? drawRange.count : 0, n, group.name + ' draw count')
    }
  }
  const room = fixture(
    local,
    ['front', 'rear', 'floor', 'pool', 'high', 'side'],
    ['floor', 'front', 'rear'],
    true,
  )
  const detailOnly = fixture(local, ['rear', 'side'], ['front'])
  const portal = fixture(across, ['blocked', 'centre', 'far', 'lip'], ['centre'])

  const chairs = ['blocked', 'centre', 'far'].map((name) => {
    const p = facing(...markers[name]).add(offset(across))
    p.y = 0
    return {
      transform: new T.Matrix4().makeTranslation(p),
      x: p.x + across.position.x,
      z: p.z + across.position.z,
    }
  })
  const seats = new T.InstancedMesh(new T.BoxGeometry(0.5, 1, 0.5), new T.MeshBasicMaterial(), 3)
  seats.geometry.computeBoundingBox()
  Object.assign(seats.userData, { chairs, slots: [], low: true })
  seats.frustumCulled = false
  across.add(seats)

  function frame({ back, moving, speed, repeat, slide = 0 } = {}) {
    const mirror = !moving && !speed
    const direct = back ? ['rear'] : ['front']
    const structural = [...direct]
    if (mirror && !back) structural.push('floor', ...(garden ? ['pool'] : []))
    const doorway = back ? [] : ['centre', 'lip']
    if (!back && slide <= 0) doorway.push('far')
    if (!back && slide < 0) doorway.push('blocked')
    const verify = (details) => {
      room(structural, details, repeat)
      detailOnly(structural, details, repeat)
      portal(doorway, [], repeat)
    }
    inspectMirror = () => verify([])
    const before = mirrors,
      version = seats.instanceMatrix.version
    visit(yaw + (back ? Math.PI : 0), moving, speed, facing(slide, 0, 0))
    assert.equal(mirrors - before, Number(mirror))
    verify(moving ? [] : direct)
    if (repeat) assert.equal(seats.instanceMatrix.version, version)
    const active = back || moving ? [] : slide < 0 ? [0, 1, 2] : slide > 0 ? [1] : [1, 2]
    assert.equal(across.visible && seats.visible ? seats.count : 0, active.length)
    for (const [i, seat] of active.entries()) {
      const matrix = new T.Matrix4()
      seats.getMatrixAt(i, matrix)
      assert.deepEqual(matrix.elements, chairs[seat].transform.elements.map(Math.fround))
    }
    views++
  }
  frame()
  frame({ repeat: true })
  // Sidestepping left reveals the blocked seats. To the right, the far
  // seat also disappears. Returning must restore the original slot order.
  for (const slide of [-4.5, 2.35, 0]) {
    frame({ moving: true, slide })
    frame({ slide })
  }
  frame({ moving: true })
  frame({ back: true, moving: true })
  frame({ back: true })
  frame({ speed: true })
  frame({ moving: true })
  frame({ back: true, moving: true })
  frame({ moving: true })
  frame()
}
for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) exercise(yaw, false)
exercise(0, true)
console.log('Visibility passed', { views, mirrors, checked })
