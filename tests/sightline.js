// Capture the same view at rest, while turning, and after a simulated stall.
// The software rasterizer is used for both variants. "pressure" exercises the
// adaptive branch with deterministic 64 ms frame spacing, not Mac GPU timing.
import { chromium } from 'playwright-core'
import { writeFile, readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
// Run against an isolated local build that matches this source checkout.
// PORT=... DPR=1.5 node tests/sightline.js pressure
const chrome = process.env.CHROME || '/usr/bin/chromium'
const root = process.cwd(),
  output = resolve(process.env.SHOTS || 'captures/sightline')
const port = Number(process.env.PORT)
assert.ok(Number.isInteger(port) && port > 0, 'set PORT to the isolated local server')
const conn = { url: 'http://127.0.0.1:' + port }
async function save(key, value) {
  await writeFile(resolve(output, key + '.json'), JSON.stringify(value, null, 2) + '\n')
}
const width = Number(process.env.WIDTH || 896)
const height = Math.round((width * 9) / 16)
// YAW=5 YAW_SCALE=2 LOCATIONS=salon,glass captures sub-degree pans and
// an independent full-detail supersample at every orientation. Measure
// the room plate before the deliberate motion of people, sparks and dust.
// Optionally supply recorded {x,z,yaw,pitch} samples for a fixed eye.
const trail = process.env.YAW_PATH
  ? JSON.parse(await readFile(process.env.YAW_PATH, 'utf8')).map(
      ({ x, z, yaw, pitch }) => [x, z, yaw, pitch],
    )
  : null
const turnCount = trail?.length ?? Number(process.env.YAW || 0)
const referenceScale = Number(process.env.YAW_SCALE || 2)
const yawStep = Number(process.env.YAW_STEP || .002)
if (trail || process.env.YAW) {
  assert.ok(Number.isInteger(turnCount) && turnCount >= 3 && turnCount <= 90)
  assert.ok([2, 3, 4].includes(referenceScale))
  assert.ok(yawStep > 0 && yawStep <= 0.05)
  if (trail)
    for (const pose of trail) {
      assert.ok(pose.every(Number.isFinite))
      assert.deepEqual(pose.slice(0, 2), trail[0].slice(0, 2), 'eye position changed')
    }
}
const paths = process.argv.slice(2)
const source = await readFile(resolve(root, process.env.LAB_RENDERER || 'public/world.js'), 'utf8')
const browser = await chromium.launch({
  executablePath: chrome,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
})
const instrument = `
const lab = window.steadiness = { captured: null, count:0, ready:()=>!pendingMaps, invalidate:()=>{renderVersion++} }
function sampleRoom(started, adaptive, settle) {
  lab.count++
  if(!lab.snap) return
  const r=renderer.info.render, g=renderer.getContext()
  const w=g.drawingBufferWidth, h=g.drawingBufferHeight
  // Isolate rendering from PNG encoding. The synchronous single-pixel
  // fence includes commands draining on the rasterizer. It is not GPU time.
  const cpu = performance.now() - started
  g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4))
  const drained = performance.now() - started
  const img = renderer.domElement.toDataURL()
  lab.captured={
    img, w, h, cpu,drained,software,adaptive,settle:!!settle,
    eye:cam.position.toArray(),angle:cam.quaternion.toArray(),
    guard:plate?.texture.type===T.HalfFloatType?'16F':'8',ratio:renderer.getPixelRatio(),
    light:!!built[oldRoom.id]?.userData.indirect,
    eyeProjection:cam.projectionMatrix.toArray(),
    buffers:renderer.info.memory.geometries,
    face:[me.x,me.z,me.yaw,me.pitch], room:oldRoom.id, moving:inMotion,
    calls:r.calls, triangles:r.triangles, materials:renderer.info.memory.textures,
    mirror:clarity.value, pendingMaps, sample:lab.snap
  }
  lab.snap=null
}
`
async function rig(conn, variant) {
  assert.match(variant, /^(pressure|software)(-(auto|speed|print|fine))?$/)
  const pressure = variant.startsWith('pressure')
  const quality = variant.split('-')[1] || 'auto'
  let body =
    instrument +
    source
      .replace(
        'function frame(now) {',
        'function frame(now) { if (lab.t != null) { if (!lab.advance) { requestAnimationFrame(frame); return } lab.advance--; now = lab.t += lab.dt } const sightStart=performance.now();',
      )
      .replace('previousCast = guests', 'sampleRoom(sightStart,adaptive,settle);previousCast = guests')
      .replace('nowInHouse = hooks.clock || Date.now', 'nowInHouse = () => 1797106500000')
  // Never accept a stale injection point. In particular software capture
  // used to silently stand in for the hardware pressure fixture.
  const device = 'software = !!device.software'
  assert.ok(body.includes(device))
  if (pressure) body = body.replace(device, 'software = false')
  assert.ok(body.includes('sampleRoom(sightStart,adaptive,settle);'))
  assert.ok(body.includes('const sightStart='))
  assert.ok(body.includes('nowInHouse = () => 1797106500000'))
  if (turnCount) {
    assert.notEqual(quality, 'speed', 'Select a full-detail mode for fine angular sampling')
    const compositor = 'if (cached) displayPass(compositor)'
    const raster = 'const ratio = inMotion'
    assert.ok(body.includes(compositor) && body.includes(raster), 'room pass changed')
    body = body
      .replace(compositor, compositor + '\n  if (cached && lab.snap) return')
      .replace(raster, 'const ratio = lab.reference ? lab.target : inMotion')
  }
  const view = await browser.newPage({
    viewport: { width, height },
    reducedMotion: 'reduce',
    deviceScaleFactor: Number(process.env.DPR || 1),
  })
  const errors = []
  view.on('pageerror', (e) => errors.push(e.message))
  view.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 480))
  })
  view.setDefaultTimeout(85000)
  await view.route('**/world.js', (route) =>
    route.fulfill({ contentType: 'application/javascript', body }),
  )
  await view.addInitScript(
    (quality) => localStorage.setItem('vesperPrefs', JSON.stringify({ quality })),
    quality,
  )
  const dir = resolve(output, variant)
  await mkdir(dir, { recursive: true })
  try {
    await view.goto(conn.url)
    await view.waitForSelector('#loading[hidden]', { state: 'attached' })
    await view.waitForFunction(() => window.steadiness?.count > 0)
    const locations = process.env.LOCATIONS?.split(',') || ['salon']
    if (trail) assert.equal(locations.length, 1, 'recorded paths need a single location')
    for (const location of locations) {
      const eye = trail?.[0] ?? {
        salon: [-1.9, 17.58, -0.42, -0.115],
        arena: [0, 7.32, 0, 0.039],
        glass: [0, 57.2, 0, 0.215],
        garden: [0, 80.8, 0, 0.19],
        home: [23, 5.6, 1.571, 0],
        pier: [10.2, 2.5, -1.79, -0.16],
        floor: [-0.1, 5.4, -2.72, -1.09],
        felt: [2.62, 1.796, 1.09, -0.49],
        skylight: [0, 5.6, 0, 1.15],
        aisle: [-4.82, -9.85, 0, 0.18],
      }[location]
      assert.ok(eye)
      const samples = []
      await view.evaluate(async ([x, z, yaw, pitch]) => {
        window.steadiness.t = null
        window.steadiness.reference = false
        const w = (window.w = await import('/world.js'))
        w.placeMe(x, z, yaw)
        w.me.pitch = pitch
      }, eye)
      await view.evaluate(async () => {
        await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
      })
      await view.waitForFunction(() => window.steadiness.ready())
      if (!process.env.NO_HUD) await view.screenshot({ path: dir + '/' + location + '-hud.png' })
      const journey = [
        ['start', 0.00001, 16, false],
        ['rest', 0, 250, true],
        ['one', 0.014, 64, false],
        ['two', 0.007, 64, false],
        ['turn', 0, 64, false],
        ['settled', 0, 240, true],
        ['again', 0.002, 64, false],
        ['end', 0, 64, false],
        ['stop', 0, 280, true],
      ]
      // Each reference is a fresh render at exactly the same pose as the
      // corresponding sweep frame. Never judge edges on different rays.
      if (turnCount) {
        journey.length = 0
        for (const reference of [false, true]) {
          for (let i = 0; i < turnCount; i++) {
            const delta = trail ? 0 : (i - (turnCount - 1) / 2) * yawStep
            journey.push(['yaw' + i + (reference ? 'ref' : ''), delta, 64, false, trail?.[i]])
          }
        }
      } else if (process.env.SWEEP) {
        for (const [i, delta] of [
          0.003, 0.014, 0.038, 0.068, 0.08, 0.07, 0.04, 0.02, 0, -0.002, -0.03, -0.09, -0.22, -0.27,
          -0.28,
        ].entries()) {
          journey.push(['pan' + i, delta, 64, false])
        }
        for (const [id, delta] of journey.slice(9)) journey.push([id + 'ref', delta, 280, true])
      }
      for (const [label, delta, dt, rest, pose] of journey) {
        const sample = await view.evaluate(
          async ({ eye, label, delta, dt, rest, target }) => {
            const lab = window.steadiness,
              w = window.w
            const tick = () => new Promise(requestAnimationFrame)
            lab.t ??= performance.now()
            lab.dt = dt
            if (target) {
              lab.reference = label.endsWith('ref')
              lab.target = target
              lab.invalidate()
            }
            lab.advance = rest ? 2 : 1
            w.me.yaw = eye[2] + delta
            if (target) w.me.pitch = eye[3]
            if (rest) {
              // Ensure an extra frame when resting even when the last one is cached.
              await tick()
              lab.invalidate()
            }
            lab.snap = label
            lab.captured = null
            for (let i = 0; i < 6 && !lab.captured; i++) await tick()
            const result = lab.captured
            lab.advance = 0
            return result
          },
          {
            eye: pose || eye,
            label,
            delta,
            dt,
            rest,
            target: turnCount ? (samples[0]?.ratio ?? 1) * referenceScale : 0,
          },
        )
        if (!sample) throw Error('No capture ' + label + ' ' + JSON.stringify(errors))
        const { img, ...row } = sample
        await writeFile(
          dir + '/' + location + '-' + label + '.png',
          Buffer.from(img.split(',')[1], 'base64'),
        )
        assert.equal(row.software, !pressure, 'wrong driver branch')
        assert.ok(row.w > 0 && row.h > 0 && row.triangles > 0)
        assert.equal(row.pendingMaps, 0, 'view still streaming')
        if (pressure && quality === 'auto' && label === 'turn')
          assert.ok(row.adaptive, 'pressure was never applied')
        if (turnCount) {
          const nativeRatio = samples[0]?.ratio ?? row.ratio
          assert.equal(row.ratio, nativeRatio * (label.endsWith('ref') ? referenceScale : 1))
          assert.equal(row.moving, false)
          assert.equal(row.mirror, 1)
        }
        samples.push(row)
        console.log(
          variant,
          location,
          label,
          row.w,
          row.h,
          row.moving ? 'motion' : 'idle',
          row.calls,
          row.triangles,
          row.mirror,
        )
      }
      for (const frame of samples.filter((row) => /^(?:pan|yaw)\d+$/.test(row.sample))) {
        const ref = samples.find((row) => row.sample === frame.sample + 'ref')
        for (const k of ['eye', 'angle', 'eyeProjection', 'room'])
          assert.deepEqual(frame[k], ref[k], frame.sample + ' ' + k)
      }
      await save(variant + '/' + location, {
        pressure,
        quality,
        width,
        height,
        dpr: Number(process.env.DPR || 1),
        ...(turnCount && { turnCount, referenceScale, yawStep, trail, layer: 'room' }),
        samples,
        errors,
      })
      assert.deepEqual(errors, [])
    }
  } finally {
    await view.context().close()
  }
}
try {
  for (const v of paths.length ? paths : ['pressure', 'software']) await rig(conn, v)
} finally {
  await browser.close()
}
