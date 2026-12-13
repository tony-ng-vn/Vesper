// Run from the Vesper project root. WORLD can point at an unbundled world.js
// candidate. Optional CONTROL compares the full mesh and lighting streams to
// an earlier version with the same architecture. No server or GPU required.
import { worldSource } from '../studio/world-source.js'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const T = createRequire(resolve('package.json'))('three')
const app = (name) => import(pathToFileURL(resolve('public', name)))
const [plan, { palace, envelope, fountains }, { seatsAt }, { furnish }] = await Promise.all(
  ['plan.js', 'palace.js', 'life.js', 'furnish.js'].map(app),
)
const kit = Uint8Array.from(
  Buffer.concat(['atelier', 'watch'].map((name) => readFileSync('public/materials/' + name + '.bin'))),
).buffer

function house(file, memory = 4, simulation = {}) {
  // Same mesh builder and kit as studio/geometry.js. Keep real Three objects
  // and baked lighting. Substitute only the browser and network boundaries.
  const source = worldSource(file, simulation.legacy ? '' : 'decodeKit(buffer)')
  const requests = new Map()
  const note = (url) => requests.set(url, (requests.get(url) ?? 0) + 1)
  const fetch = async (url, options) => {
    assert.match(
      url,
      /^\/materials\/(bounce\/[a-z]+\.vgi|[a-z]+\.ao|atelier\.bin|watch\.bin|vistas\.vst)$/,
    )
    note(url)
    return simulation.fetch?.(url, options) ?? new Response(readFileSync('public' + url))
  }
  const sampler = {
    load(url, done) {
      note(url)
      const texture = new T.Texture()
      queueMicrotask(() => done(texture))
      return texture
    },
  }
  const web = Object.create(globalThis, { navigator: { value: { deviceMemory: memory } } })
  const run = new Function(
    'T',
    'plan',
    'buffer',
    'palace',
    'envelope',
    'fountains',
    'seatsAt',
    'furnish',
    'globalThis',
    'fetch',
    'loader',
    'clock',
    'AbortSignal',
    `
    const {setTimeout, clearTimeout} = clock
    const { residents, rooms, roomAt, tables, level, distance, traversable, route } = plan
    const matchMedia = () => ({matches:true}), sign = () => new T.Texture()
    ${source}
    sampler = loader
    software = ${!!simulation.software}
    tex = new Proxy({}, {get: (textures, id) => textures[id] ??= new T.Texture()})
    scene = new T.Scene()
    cast = new T.Scene()
    cam = new T.PerspectiveCamera(65, 1.7, .045, 95)
    const jobs = [], light = illuminate
    illuminate = (...args) => {
      const job = light(...args)
      jobs.push(job)
      return job
    }
    return {
      built, scene,
      async boot() {
        await loadWorkshop()
        await loadVistas()
        return [!!kit.chair, !!kit.watch, distant.size]
      },
      async clock(r) {
        await watchFor(r)
        return !!kit.watch
      },
      single(r) {build(r); return built[r.id]},
      warm: r => prepare(r),
      evict(id) {evictRoom(id)},
      get waiting() {return pendingMaps},
      get reserve() {return arrivals},
      get limit() {return roomLimit},
      async ready() {await Promise.all(jobs.splice(0))},
      synthetic(g) {
        reset()
        startMesh()
        batch.trim = []
        add(g, 2, 3, 4, .1, .1, .1, 0xffffff, 1)
        add(g, -2, -3, -4, 1, 1, 1, 0xff0000, -3)
        return geometry()
      },
      visit(r, motion=false, yaw=0) {
        Object.assign(me, {x:r.x,z:r.z,yaw})
        oldRoom = r
        inMotion = motion
        cam.position.set(r.x, level(r.x,r.z)+1.81, r.z)
        cam.rotation.set(.04,yaw,0,'YXZ')
        visibleRooms(r,true)
        return built[r.id]
      },
    }
  `,
  )
  const world = run(
    T,
    plan,
    kit,
    palace,
    envelope,
    fountains,
    seatsAt,
    furnish,
    web,
    fetch,
    sampler,
    simulation.clock ?? globalThis,
    simulation.legacy ? {} : AbortSignal,
  )
  return Object.assign(world, { requests })
}

function checkStaging(world) {
  // Force two reallocations and cross the 16-bit primitive restart boundary.
  // The smaller batch afterwards must own only its populated prefix.
  function triangle(n) {
    const g = new T.BufferGeometry()
    const p = new Float32Array(3 * n)
    p[0] = 1
    const normal = new Float32Array(3 * n)
    for (let i = 2; i < normal.length; i += 3) normal[i] = 1
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    g.setAttribute('normal', new T.BufferAttribute(normal, 3))
    g.setIndex([0, 1, n - 1])
    return g
  }
  const large = world.synthetic(triangle(32769))
  const tiny = world.synthetic(triangle(3))
  assert.ok(large.index.array instanceof Uint32Array)
  assert.ok(tiny.index.array instanceof Uint16Array)
  assert.deepEqual([...large.index.array], [32769, 32770, 65537, 0, 1, 32768])
  assert.deepEqual([...tiny.index.array], [3, 4, 5, 0, 1, 2])
  for (const [geo, n] of [
    [large, 32769],
    [tiny, 3],
  ]) {
    assert.equal(geo.userData.primary, 3)
    const { position, normal, tint, finish } = geo.attributes
    assert.equal(position.count, n * 2)
    assert.equal(position.array.byteLength, 24 * n)
    assert.ok(normal.normalized && normal.array instanceof Int16Array)
    assert.ok(tint.normalized && tint.array instanceof Uint16Array)
    assert.ok(finish.array instanceof Int8Array)
    assert.equal(finish.getX(n - 1), 1)
    assert.equal(finish.getX(n), -3)
    assert.equal(position.getX(n), -1)
    assert.equal(normal.getZ(n), 1)
    assert.equal(tint.getY(n), 0)
    assert.equal(tint.array[n * 3], Math.round(65535 / 1.125))
  }
}

function digest(group) {
  const hash = createHash('sha256')
  for (const obj of group.children) {
    const g = obj.geometry
    for (const attr of Object.values(g.attributes)) hash.update(attr.array)
    // Portal culling may have compacted the draw prefix in place. Hash the
    // complete immutable source, including every currently hidden triangle.
    const indices = obj.userData.chunks?.source ?? g.index?.array
    if (indices) hash.update(indices)
    hash.update(String(g.userData.primary))
  }
  return hash.digest('hex')
}

function disposal(group) {
  const { full, motion, maps } = group.userData
  const unique = new Set([full, motion, maps.traffic, maps.baked])
  if (group.userData.travelDetail) unique.add(group.userData.travelDetail)
  if (group.userData.slab) unique.add(group.userData.slab)
  const shared = new Set()
  for (const obj of group.children) {
    unique.add(obj.material)
    if (obj.userData.chairs) {
      shared.add(obj.geometry)
      unique.add(obj)
    } else unique.add(obj.geometry)
  }
  assert.ok(shared.size > 0)
  const counts = new Map()
  for (const resource of [...unique, ...shared]) {
    resource.addEventListener('dispose', () => counts.set(resource, (counts.get(resource) || 0) + 1))
  }
  return () => {
    assert.equal(group.parent, null)
    assert.equal(maps.closed, true)
    for (const resource of unique)
      assert.equal(counts.get(resource), 1, resource.type + ' not released exactly once')
    for (const g of shared) assert.ok(!counts.has(g), 'shared chair geometry disposed')
  }
}

// Exercise a stalled request both before and after receiving headers. The
// fake clock advances only the AO deadline. Normal VGI fetches still use the
// production decoder and a healthy fallback reads the real visibility file.
async function checkFallback(file) {
  let phase, pending
  const deadlines = new Map()
  const app = house(file, 4, {
    clock: {
      setTimeout(fn, delay) {
        deadlines.set(fn, delay)
        return fn
      },
      clearTimeout: (fn) => deadlines.delete(fn),
    },
    fetch(url, options) {
      if (url === '/materials/bounce/arena.vgi') return new Response(null, { status: 503 })
      if (url !== '/materials/arena.ao' || phase === 'ok') return
      const hold = () => {
        pending = options?.signal
        return new Promise((_, reject) =>
          pending?.addEventListener('abort', () => reject(pending.reason), { once: true }),
        )
      }
      return phase === 'headers' ? hold() : { ok: true, arrayBuffer: hold }
    },
  })
  for (phase of ['headers', 'body', 'ok']) {
    pending = null
    const group = app.single(plan.room('arena'))
    const before = digest(group)
    await new Promise((resolve) => setImmediate(resolve))
    if (phase !== 'ok') {
      assert.equal(pending?.aborted, false, phase + ' must be cancellable')
      assert.deepEqual([...deadlines.values()], [7000])
      if (phase === 'headers') app.evict('arena')
      else deadlines.keys().next().value()
      assert.equal(pending.aborted, true, phase + ' should be aborted')
    }
    await app.ready()
    assert.equal(deadlines.size, 0)
    assert.equal(app.waiting, 0)
    assert.equal(group.userData.maps.pendingAO, null)
    if (phase === 'ok') {
      assert.equal(group.userData.indirect, false)
      assert.notEqual(digest(group), before, 'working AO fallback must shade the room')
    } else assert.equal(digest(group), before, 'cancelled AO must leave the mesh untouched')
    if (phase === 'body') app.evict('arena')
  }
}

async function checkPrefetch(file) {
  const deadlines = new Map()
  let priorities, phase, pending
  const app = house(file, 4, {
    legacy: true,
    clock: {
      setTimeout(fn, delay) {
        deadlines.set(fn, delay)
        return fn
      },
      clearTimeout: (fn) => deadlines.delete(fn),
    },
    fetch(url, { signal, priority } = {}) {
      if (!url.endsWith('/horology.vgi')) return
      priorities.push(priority)
      if (phase === 'http') return new Response(null, { status: 404 })
      if (['recover', 'claim'].includes(phase) && priority === 'auto') return
      pending = signal
      return new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
      )
    },
  })
  const tick = () => new Promise((resolve) => setImmediate(resolve))
  const expire = async () => {
    assert.deepEqual([...deadlines.values()], [7000])
    deadlines.keys().next().value()
    assert.ok(pending.aborted)
    await tick()
  }
  const [chair, watch, vistas] = await app.boot()
  assert.ok(chair && !watch && vistas > 0, 'the common workshop kit excludes the clock')
  const nearby = ['bids', 'orangery', 'horology']
  for (const r of plan.rooms) if (!nearby.includes(r.id)) assert.equal(await app.clock(r), false)
  assert.ok(!app.requests.has('/materials/watch.bin'), 'a distant vista requested the model')
  const models = await Promise.all(nearby.map((id) => app.clock(plan.room(id))))
  assert.ok(models.every(Boolean), 'Bells must be built with the watch from either doorway')
  assert.equal(app.requests.get('/materials/watch.bin'), 1, 'doorway requests must coalesce')
  assert.equal(deadlines.size, 0)
  const r = plan.room('horology')
  for (phase of ['recover', 'claim', 'timeout', 'http', 'evict', 'active']) {
    priorities = []
    if (phase !== 'active') {
      app.warm(r)
      // In the claim case the guest arrives before the low-priority deadline.
      if (phase !== 'http' && phase !== 'claim') await expire()
      assert.deepEqual(priorities, ['low'], 'a speculative request cannot retry itself')
    }
    const group = app.single(r)
    await tick()
    if (['claim', 'timeout', 'active'].includes(phase)) await expire()
    if (phase === 'evict') {
      app.evict(r.id)
      assert.ok(pending.aborted)
    }
    await app.ready()
    assert.equal(deadlines.size, 0)
    assert.equal(app.waiting, 0)
    assert.equal(group.userData.maps.pendingBounce, null)
    const expected = phase === 'active' ? ['auto'] : phase === 'http' ? ['low'] : ['low', 'auto']
    assert.deepEqual(priorities, expected, phase)
    if (phase === 'evict') assert.equal(group.userData.indirect, undefined)
    else {
      assert.equal(group.userData.indirect, ['recover', 'claim'].includes(phase), phase)
      app.evict(r.id)
    }
  }
  assert.equal(app.requests.get('/materials/horology.ao'), 3)
}

const file = process.env.WORLD || 'public/world.js'
// Reserved maps can still be in flight when the player reaches the room.
// Only the claimed destination contributes to the first-frame wait.
{
  const first = house(file)
  const room = plan.room('cards')
  first.warm(room)
  assert.equal(first.waiting, 0)
  first.single(room)
  assert.equal(first.waiting, 4, 'three room textures and the lighting job')
  await first.ready()
  assert.equal(first.waiting, 0)
}
await checkPrefetch(file)
await checkFallback(file)
const world = house(file, 4, { software: true })
const control = process.env.CONTROL && house(process.env.CONTROL, 8)
assert.equal(world.limit, 6)
checkStaging(world)
const room = plan.room
const path = [
  'arena',
  'orangery',
  'home',
  ...plan.rooms.map((r) => r.id),
  'prison',
  'vault',
  'arena',
  'orangery',
  'home',
]

// Warm three consecutive destinations with capacity for two. The dropped
// record must be closed. Claiming the latest must not request its maps twice.
world.warm(room('library'))
const dropped = world.reserve.get('library')
for (const id of ['home', 'arena']) world.warm(room(id))
assert.equal(dropped.closed, true)
assert.equal(world.reserve.size, 2)
assert.ok(!world.reserve.has('library'))
assert.equal(world.waiting, 0)
const warmed = world.reserve.get('arena')
const old = world.visit(room('arena'))
assert.equal(old.userData.maps, warmed)
for (const name of ['arena-bake.png', 'wear/arena.webp', 'bounce/arena.vgi']) {
  assert.equal(world.requests.get('/materials/' + name), 1)
}
const disposed = disposal(old)
const prior = digest(old)
// Evict during motion, with the separate floor material detached.
world.visit(room('arena'), true)
assert.equal(old.userData.slabMesh.material, old.userData.motion)
// Move away synchronously. All initial fetches are still in flight at eviction.
for (const id of ['sky', 'dorm', 'vault', 'mint', 'workshop', 'exile', 'kitchen', 'garden'])
  world.visit(room(id))
assert.notEqual(world.built.arena, old)
await world.ready()
disposed()
assert.equal(digest(old), prior, 'late lighting changed a detached mesh')
assert.equal(world.waiting, 0)

const signatures = new Map(),
  views = new Map()
let comparisons = 0,
  sweeps = 0
for (const id of path) {
  const r = room(id)
  world.warm(r)
  const group = world.visit(r)
  await world.ready()
  assert.equal(group.userData.indirect, true, id + ' indirect light')
  assert.equal(world.waiting, 0)
  assert.ok(Object.keys(world.built).length <= world.limit)
  assert.equal(world.scene.children.length, Object.keys(world.built).length)
  assert.equal(group.parent, world.scene)
  assert.ok(group.visible)
  const { full, slab, slabMesh } = group.userData
  assert.equal(full.defines.ABOVE_FLOOR, 1)
  assert.equal(slab.defines.ABOVE_FLOOR, undefined)
  assert.equal(slab.uniforms, full.uniforms)
  assert.ok(slabMesh.geometry.attributes.finish.array.includes(5))
  for (const mesh of group.children) {
    const finish = mesh.geometry.attributes.finish
    if (!finish) continue
    assert.equal(finish.array.some((kind) => kind > 4), mesh === slabMesh, id + ' floor batch')
    if (mesh.visible) assert.equal(mesh.material, mesh === slabMesh ? slab : full)
  }
  const signature = digest(group)
  if (signatures.has(id)) {
    comparisons++
    assert.equal(signature, signatures.get(id), 'rebuilt ' + id)
  }
  if (control) {
    const reference = control.visit(r)
    await control.ready()
    assert.equal(reference.userData.indirect, true, 'control indirect light ' + id)
    assert.equal(signature, digest(reference), 'control ' + id)
  }
  signatures.set(id, signature)
  if (!['arena', 'home', 'orangery'].includes(id)) continue
  for (const moving of [true, false])
    for (let i = 0; i < 8; i++) {
      world.visit(r, moving, (i * Math.PI) / 4)
      const key = [id, moving, i].join('/')
      const hash = createHash('sha256')
      for (const obj of group.children) {
        if (!obj.visible) continue
        const g = obj.geometry
        if (g.attributes.finish)
          assert.equal(obj.material, moving ? group.userData.motion : obj === slabMesh ? slab : full)
        const count = Math.min(g.index?.count ?? 0, g.drawRange.count)
        assert.equal(count % 3, 0)
        if (g.index) hash.update(g.index.array.subarray(0, count))
        if (obj.isInstancedMesh) hash.update(obj.instanceMatrix.array.subarray(0, 16 * obj.count))
      }
      const value = hash.digest('hex')
      if (views.has(key)) assert.equal(value, views.get(key), 'unstable draw ' + key)
      views.set(key, value)
      sweeps++
    }
  assert.equal(digest(group), signature, 'view change corrupted ' + id)
}
assert.equal(signatures.size, plan.rooms.length)
assert.ok(comparisons >= 3)
console.log(
  'Room cache passed',
  JSON.stringify({
    rooms: signatures.size,
    comparisons,
    sweeps,
    limit: world.limit,
    control: !!control,
  }),
)
