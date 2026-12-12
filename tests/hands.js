// Isolate the visitor's first-person mesh pass from the running game.
// All hooks live on the local Playwright page, with no game session.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
const folder = process.env.SHOTS || 'captures/hands'
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--disable-dev-shm-usage',
  ],
})
const page = await browser.newPage()
const failures = [],
  samples = []
let recovery, buffers
page.on('pageerror', (e) => failures.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('404')) failures.push(m.text())
})
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const poses = {
  idle: [null, null, 0],
  outfit: [null, 'wave', 1440, null, false, '#782334', '#EEE0CA'],
  coffee: ['coffee', null, 0],
  tea: ['tea', null, 0],
  water: ['water', null, 0],
  cake: ['cake', null, 0],
  wave: [null, 'wave', 830],
  waveLeft: ['coffee', 'wave', 1120],
  crest: [null, 'wave', 1440],
  tap: ['coffee', 'clap', 920],
  clap: [null, 'clap', 920],
  wide: [null, 'clap', 730],
  tapCake: ['cake', 'clap', 920],
  tapWide: ['coffee', 'clap', 1110],
  toast: ['tea', 'toast', 1150],
  sip: [null, 'sip', 1060, 'water'],
  taste: [null, 'eat', 1010, 'cake'],
  jasmine: [null, 'sip', 1060, 'tea'],
  espresso: [null, 'sip', 1060, 'coffee'],
  sunrise: ['tea', null, 0, null, false, null, null, [1.2, 0.95, 0.81]],
  evening: ['tea', null, 0, null, false, null, null, [0.8, 0.98, 1.23]],
  window: ['tea', null, 0, null, false, null, null, [1.2, 0.95, 0.81], [-0.51, 0.39, -0.23]],
  turning: ['tea', null, 0, null, false, null, null, [1.2, 0.95, 0.81], [-0.51, 0.39, -0.23], 0.63],
  ended: [null, 'clap', 2000],
  still: ['coffee', 'wave', 850, null, true],
  nod: [null, 'nod', 480],
  bow: [null, 'bow', 450],
  future: [null, 'wave', -50],
  invalid: ['other', 'other', 0],
}
const selected = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(poses)
try {
  await page.route(base + '/study', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block}</style><canvas></canvas>',
    }),
  )
  await page.goto(base + '/study')
  await page.evaluate(async () => {
    const T = await import('/lib/three.module.min.js')
    const { createHands } = await import('/hands.js')
    const canvas = document.querySelector('canvas')
    const renderer = new T.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true })
    const scene = new T.Scene()
    const cam = new T.PerspectiveCamera(65, 1, 0.045, 95)
    const wall = new T.Mesh(new T.PlaneGeometry(8, 8), new T.MeshBasicMaterial({ color: 0x3e3734 }))
    wall.position.z = -0.23
    scene.add(wall)
    const hands = createHands(T)
    const visitorModels = new Set(),
      visitorMaterials = new Set()
    let bytes = 0
    const render = renderer.render.bind(renderer)
    renderer.render = (root, camera) => {
      if (root !== scene)
        root.traverseVisible((mesh) => {
          if (!mesh.isMesh || visitorModels.has(mesh.geometry)) return
          const g = mesh.geometry
          for (const attribute of [g.index, ...Object.values(g.attributes)]) {
            if (!attribute.array.every(Number.isFinite)) throw Error('Invalid mesh data')
            bytes += attribute.array.byteLength
          }
          visitorModels.add(g)
          visitorMaterials.add(mesh.material)
        })
      render(root, camera)
    }
    window.inventory = () => ({ bytes, models: visitorModels.size, materials: visitorMaterials.size })
    function measure(width, height) {
      // A near wall fills the background. Count pixels with a visible change
      // to catch occlusion by the previously rendered world depth buffer.
      const gl = renderer.getContext()
      const data = new Uint8Array(width * height * 4)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data)
      let hash = 2166136261,
        pixels = 0
      for (let i = 0; i < data.length; i += 4) {
        if (Math.abs(data[i] - 62) + Math.abs(data[i + 1] - 55) + Math.abs(data[i + 2] - 52) > 10)
          pixels++
        if (!(i % 8))
          hash = Math.imul(hash ^ ((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]), 16777619)
      }
      return { hash: hash >>> 0, pixels }
    }
    window.guest = (
      [holding, id, at, item, reduced = false, dye, accent, light, direction, yaw = 0],
      width,
      height,
      seconds = 5.12,
      moving = false,
    ) => {
      if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height)
      cam.rotation.y = yaw
      const rotation = cam.quaternion.clone()
      cam.aspect = width / height
      cam.updateProjectionMatrix()
      renderer.render(scene, cam)
      const before = renderer.info.render.calls,
        triangles = renderer.info.render.triangles
      hands(
        renderer,
        cam,
        seconds,
        {
          now: 10000,
          rest: null,
          holding,
          dye,
          accent,
          light,
          direction: direction ? new Float32Array(direction) : undefined,
          motion: id ? { id, at: 10000 - at, item } : null,
        },
        reduced,
        moving,
      )
      if (!rotation.equals(cam.quaternion)) throw Error('World camera moved')
      if (!renderer.autoClear || !renderer.info.autoReset || renderer.getRenderTarget() !== null)
        throw Error('Renderer state was changed')
      return {
        ...measure(width, height),
        calls: renderer.info.render.calls - before,
        triangles: renderer.info.render.triangles - triangles,
        geometries: renderer.info.memory.geometries,
      }
    }
    window.offscreen = () => {
      const target = new T.WebGLRenderTarget(256, 160)
      renderer.setRenderTarget(target)
      renderer.autoClear = false
      renderer.info.autoReset = false
      renderer.clear()
      renderer.render(scene, cam)
      const projection = cam.projectionMatrix.clone()
      hands(renderer, cam, 6, { now: 8000, holding: 'tea' }, false, false)
      if (
        renderer.autoClear ||
        renderer.info.autoReset ||
        renderer.getRenderTarget() !== target ||
        !projection.equals(cam.projectionMatrix)
      )
        throw Error('Offscreen pass changed renderer or camera')
      renderer.setRenderTarget(null)
      target.dispose()
      renderer.autoClear = true
      renderer.info.autoReset = true
    }
    window.restore = async () => {
      if (!renderer.getContext().getExtension('WEBGL_lose_context')) return false
      function event(name) {
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error(name + ' timed out')), 7000)
          canvas.addEventListener(
            name,
            () => {
              clearTimeout(timer)
              resolve()
            },
            { once: true },
          )
        })
      }
      let waiting = event('webglcontextlost')
      renderer.forceContextLoss()
      await waiting
      await new Promise((resolve) => setTimeout(resolve, 140))
      waiting = event('webglcontextrestored')
      renderer.forceContextRestore()
      await waiting
      return true
    }
    window.disposeVisitor = () => {
      hands.dispose()
      return renderer.info.memory.geometries
    }
  })
  for (const label of (process.env.SIZES || '1024x640,375x667').split(',')) {
    const [width, height] = label.split('x').map(Number)
    await page.setViewportSize({ width, height })
    for (const name of selected) {
      assert.ok(poses[name], 'Unknown pose ' + name)
      const metrics = await page.evaluate((args) => window.guest(...args), [poses[name], width, height])
      const off = ['idle', 'ended', 'nod', 'bow', 'future', 'invalid'].includes(name)
      if (off) {
        assert.equal(metrics.calls, 0, name)
        assert.equal(metrics.pixels, 0, name)
      } else {
        assert.ok(metrics.calls > 0 && metrics.calls <= 6, name)
        assert.ok(metrics.triangles > 0 && metrics.triangles < 22000, name)
        const coverage = metrics.pixels / (width * height)
        assert.ok(
          coverage > 0.002 && coverage < 0.57,
          name + ' visible coverage ' + coverage + ' at ' + label,
        )
      }
      samples.push({ name, width, height, ...metrics })
      await page.screenshot({ path: folder + '/' + name + '-' + label + '.jpg', quality: 96 })
    }
    console.log(label, selected.length, 'samples')
  }
  await page.evaluate(() => window.offscreen())
  const small = (pose, time, moving) =>
    page.evaluate((args) => window.guest(...args), [pose, 480, 320, time, moving])
  const still = await small(poses.still, 2, false)
  assert.deepEqual(await small(poses.still, 4, true), still, 'Reduced motion should be static')
  const crest = await small(poses.crest, 3, false)
  const dyed = await small(poses.outfit, 3, false)
  assert.notEqual(dyed.hash, crest.hash, 'Changing tailoring should affect visible pixels')
  assert.equal(dyed.geometries, crest.geometries, 'Changing clothes should reuse geometry')
  assert.deepEqual(
    await small(poses.crest, 3, false),
    crest,
    'Restoring the stock uniform should restore the image',
  )
  assert.notEqual(
    (await small(poses.crest, 4, true)).hash,
    crest.hash,
    'Walking should affect the wave',
  )
  const sunrise = await small(poses.sunrise, 5, false)
  const evening = await small(poses.evening, 5, false)
  assert.notEqual(sunrise.hash, evening.hash, 'Room illumination should affect the visitor')
  assert.equal(sunrise.geometries, evening.geometries, 'Ambient probe changes should reuse geometry')
  const axis = await small(poses.window, 5, false)
  const turning = await small(poses.turning, 5, false)
  assert.notEqual(axis.hash, sunrise.hash, 'The dominant light should move the highlights')
  assert.notEqual(
    turning.hash,
    axis.hash,
    'The dominant light should follow the room as the camera turns',
  )
  assert.deepEqual(
    await small([...poses.sunrise, [0, 0, 0]], 5, false),
    sunrise,
    'No dominant source uses the neutral fill',
  )
  buffers = await page.evaluate(() => window.inventory())
  assert.ok(buffers.bytes < 2000000)
  assert.equal(buffers.materials, 1)
  console.log('Vertex and index buffers', buffers)
  recovery = await page.evaluate(() => window.restore())
  if (recovery) {
    const after = await small(poses.still, 2, false)
    assert.equal(after.hash, still.hash, 'The visitor should return after a graphics reset')
    assert.equal(after.calls, still.calls)
  }
  assert.equal(await page.evaluate(() => window.disposeVisitor()), 1)
  console.log(
    'Verified offscreen state, motion, outfit, lighting and teardown. Graphics reset',
    recovery ? 'passed' : 'unavailable',
  )
  assert.deepEqual(failures, [])
} finally {
  writeFileSync(
    folder + '/report.json',
    JSON.stringify({ samples, failures, recovery, buffers }, null, 2),
  )
  console.log(failures.slice(0, 2))
  await browser.close()
}
