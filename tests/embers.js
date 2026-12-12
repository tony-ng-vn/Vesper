// Node smoke test by default. For measured image differences run
// PORT=3184 SHOTS=/tmp/embers node tests/embers.js --webgl
// against a disposable local game.
import * as T from 'three'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { room, clear } from '../public/plan.js'
import { createEmbers } from '../public/embers.js'

const cast = new T.Scene()
const update = createEmbers(T, cast)
assert.equal(cast.children.length, 1)
const mesh = cast.children[0]
const { geometry: g, material: m } = mesh
assert.ok(!mesh.visible && m.transparent && !m.depthWrite && m.depthTest)
assert.equal(m.blending, T.AdditiveBlending)
assert.equal(Object.keys(m.uniforms).length, 1)
for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite))
let end = 0
for (const id of ['arena', 'home']) {
  const r = room(id)
  update(r, 12.625, true)
  assert.ok(mesh.visible)
  assert.deepEqual(mesh.position.toArray(), [r.x, 0, r.z])
  assert.equal(m.uniforms.seconds.value, 12.625)
  const { start, count } = g.drawRange
  assert.equal(start, end)
  assert.equal(count % 3, 0)
  assert.ok(count / 3 <= 2000)
  end = start + count
  const anchors = Array.from({ length: 4 }, () => new Set())
  const p = new T.Vector3()
  for (let i = start; i < end; i++) {
    const v = g.index.array[i]
    p.fromBufferAttribute(g.attributes.position, v)
    assert.ok(g.boundingSphere.containsPoint(p))
    const kind = g.attributes.source.getX(v)
    anchors[kind].add(p.toArray().join(','))
    if (id === 'arena') {
      assert.ok(Math.abs(Math.hypot(p.x, p.z) - 1.916) < 0.001)
      if (kind === 1) assert.ok(Math.abs(p.y - 1.736) < 0.001)
    } else {
      assert.ok(p.x < -10.06 && p.x > -10.49)
      if (kind === 1) assert.ok(p.y > 2.5 && p.y < 2.88)
    }
  }
  assert.deepEqual(
    anchors.map((a) => a.size),
    id === 'arena' ? [0, 4, 4, 0] : [11, 6, 17, 11],
  )
  update(r, 14.4, false)
  assert.equal(mesh.visible, false)
  console.log(id, count / 3, 'triangles')
}
assert.equal(end, g.index.count)
for (const r of [null, room('library'), room('kitchen'), room('vault')]) {
  update(r, 72, true)
  assert.equal(mesh.visible, false)
}
console.log('PASS one shared mesh, anchored emitters and reduced motion')
if (process.argv.includes('--webgl')) await webgl()

// The probe is appended to one local response, so the game exports no test
// controls. Advance only the light clock. The actual cached room depth and
// all the actor occluders are retained for every measured frame.
function installProbe() {
  window.emberStatus = () => ({
    id: oldRoom?.id,
    moving: inMotion,
    maps: pendingMaps,
    ready: !!company && !!compositor,
  })
  window.emberFrames = (times) => {
    const effect = cast.getObjectByName('Hearth and taper light')
    const saved = updateEmbers
    const image = document.createElement('canvas')
    const { width, height } = renderer.domElement
    image.width = width
    image.height = height
    const ctx = image.getContext('2d', { willReadFrequently: true })
    const frames = []
    let prev = null
    try {
      for (const t of times) {
        let draws = 0
        effect.onBeforeRender = () => draws++
        updateEmbers = t == null ? saved : (r) => saved(r, t, true)
        composeActors(true)
        ctx.drawImage(renderer.domElement, 0, 0)
        const data = ctx.getImageData(0, 0, width, height).data
        let peak = 0,
          changed = 0,
          energy = 0
        if (prev)
          for (let j = 0; j < data.length; j += 4) {
            let delta = 0
            for (let k = 0; k < 3; k++) delta = Math.max(delta, Math.abs(data[j + k] - prev[j + k]))
            peak = Math.max(peak, delta)
            if (delta > 2) changed++
            energy += delta
          }
        frames.push({
          t,
          draws,
          visible: effect.visible,
          changed,
          peak,
          energy,
          image: image.toDataURL('image/jpeg', 0.97),
        })
        prev = data
      }
      return { width, height, frames }
    } finally {
      updateEmbers = saved
      delete effect.onBeforeRender
      composeActors(true)
    }
  }
  // An opaque panel in the same framebuffer must occlude the whole effect
  // from either side. Also catch accidental extra draws in a single pass.
  window.emberOcclusion = () => {
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(52, 1, 0.05, 45)
    const target = new T.WebGLRenderTarget(96, 96)
    const panel = new T.Mesh(
      new T.PlaneGeometry(5, 5),
      new T.MeshBasicMaterial({ color: 0, side: T.DoubleSide }),
    )
    const update = createEmbers(T, scene)
    scene.background = new T.Color(0)
    scene.add(panel)
    const gl = renderer
    const saved = gl.getRenderTarget()
    const bytes = new Uint8Array(96 * 96 * 4)
    const values = []
    function render(block) {
      panel.visible = block
      gl.info.reset()
      gl.render(scene, cam)
      gl.readRenderTargetPixels(target, 0, 0, 96, 96, bytes)
      const visible = bytes.some((c, i) => i % 4 !== 3 && c > 0)
      return { visible, draws: gl.info.render.calls }
    }
    try {
      gl.setRenderTarget(target)
      for (const id of ['arena', 'home']) {
        update({ id, x: 0, z: 0 }, 0.86, true)
        const center = scene.children[0].geometry.boundingSphere.center
        for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
          cam.position.set(Math.sin(a) * 5, 0.37, Math.cos(a) * 5).add(center)
          cam.lookAt(center)
          panel.position.copy(cam.position).lerp(center, 0.22)
          panel.quaternion.copy(cam.quaternion)
          values.push({ id, a, free: render(false), blocked: render(true) })
        }
      }
      return values
    } finally {
      gl.setRenderTarget(saved)
      for (const item of scene.children) {
        item.geometry.dispose()
        item.material.dispose()
      }
      target.dispose()
    }
  }
}

async function webgl() {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: [
      '--no-sandbox',
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      '--disable-dev-shm-usage',
    ],
  })
  const width = Number(process.env.WIDTH) || 900
  const page = await browser.newPage({
    viewport: { width, height: Math.round(width * 0.625) },
    reducedMotion: 'reduce',
  })
  const dir = process.env.SHOTS || 'captures/embers'
  mkdirSync(dir, { recursive: true })
  const issues = []
  page.on('pageerror', (e) => {
    console.error(e.message)
    issues.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text().slice(0, 500))
      issues.push(m.text().slice(0, 500))
    }
  })
  page.setDefaultTimeout(150000)
  await page.route('**/world.js', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      body: (await response.text()) + '\n;(' + installProbe.toString() + ')()',
    })
  })
  try {
    await page.goto('http://127.0.0.1:' + (process.env.PORT || 3000))
    await page.waitForSelector('#loading[hidden]', { state: 'attached' })
    await page.keyboard.press('h')
    await page.waitForSelector('body.clean', { state: 'attached' })
    await page.waitForFunction(() => window.emberStatus().ready)
    const depth = await page.evaluate(() => window.emberOcclusion())
    assert.deepEqual(issues, [])
    for (const view of depth) {
      assert.deepEqual(view.free, { visible: true, draws: 1 })
      assert.deepEqual(view.blocked, { visible: false, draws: 2 })
    }
    console.log('PASS', depth.length, 'occluded views, one light draw per visible pass')
    const report = { depth, images: [], issues }
    for (const [name, id, x, z, X, Z, y] of [
      ['crown', 'arena', 0, 3.06, 0, 0, 1.01],
      ['wick', 'arena', 2.62, 1.796, 1.355, 1.355, 1.72],
      ['hearth', 'home', -1.93, 5.6, -10.31, 5.606, 1.3],
      ['grate', 'home', -6.65, 1.38, -10.31, 5.606, 1.27],
      ['mantel', 'home', -7.53, 9.14, -10.31, 5.606, 1.73],
    ]) {
      const r = room(id),
        point = [
          r.x + x,
          r.z + z,
          Math.atan2(x - X, z - Z),
          Math.atan2(y - 1.81, Math.hypot(x - X, z - Z)),
        ]
      assert.ok(clear(...point.slice(0, 2)))
      await page.evaluate(async (p) => {
        const w = await import('/world.js')
        w.placeMe(...p)
        w.me.pitch = p[3]
        for (let n = 0; n < 6; n++) await new Promise(requestAnimationFrame)
      }, point)
      await page.waitForFunction((id) => {
        const state = window.emberStatus()
        return state.id === id && !state.moving && !state.maps && state.ready
      }, id)
      const result = await page.evaluate(() => window.emberFrames([null, 0, 0.42, 0.96]))
      for (const frame of result.frames) {
        writeFileSync(
          dir + '/' + name + '-' + (frame.t ?? 'off') + '.jpg',
          Buffer.from(frame.image.split(',')[1], 'base64'),
        )
        delete frame.image
        assert.equal(frame.visible, frame.t !== null)
        if (frame.visible) {
          assert.ok(frame.draws >= 1 && frame.draws <= 2)
          assert.ok(frame.changed > 0 && frame.peak > 2, name + ' has no visible light change')
        } else assert.equal(frame.draws, 0)
      }
      report.images.push({ name, point, ...result })
      writeFileSync(dir + '/report.json', JSON.stringify(report, null, 2))
      console.log(name, result.frames.map((f) => f.changed).join(' / '), 'pixels changed')
      assert.deepEqual(issues, [])
    }
  } finally {
    await browser.close()
  }
}
