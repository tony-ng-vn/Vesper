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
const paths = process.argv.slice(2)
const source = await readFile(resolve(root, 'public/world.js'), 'utf8')
const browser = await chromium.launch({
  executablePath: chrome,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
})
const instrument = `
const lab = window.steadiness = { captured: null, count:0, ready:()=>!pendingMaps, invalidate:()=>{renderVersion++} }
function sampleRoom() {
  lab.count++
  if(!lab.snap) return
  const r=renderer.info.render, g=renderer.getContext()
  const w=g.drawingBufferWidth, h=g.drawingBufferHeight
  const img = renderer.domElement.toDataURL()
  lab.captured={
    img, w, h, face:[me.x,me.z,me.yaw,me.pitch], room:oldRoom.id, moving:inMotion,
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
        'function frame(now) { if (lab.t != null) { if (!lab.advance) { requestAnimationFrame(frame); return } lab.advance--; now = lab.t += lab.dt }',
      )
      .replace('previousCast = guests', 'sampleRoom();previousCast = guests')
  if (pressure) body = body.replace('if (probe) {', 'software=false; if(probe) {')
  assert.ok(body.includes('sampleRoom();'))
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
    const locations = process.env.LOCATIONS?.split(',') || ['salon']
    for (const location of locations) {
      const eye = {
        salon: [-1.9, 17.58, -0.42, -0.115],
        arena: [0, 7.32, 0, 0.039],
        glass: [0, 57.2, 0, 0.215],
        garden: [0, 80.8, 0, 0.19],
        home: [23, 5.6, 1.571, 0],
      }[location]
      assert.ok(eye)
      const samples = []
      await view.evaluate(async ([x, z, yaw, pitch]) => {
        window.steadiness.t = null
        const w = (window.w = await import('/world.js'))
        w.placeMe(x, z, yaw)
        w.me.pitch = pitch
      }, eye)
      await view.evaluate(async () => {
        await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
      })
      await view.waitForFunction(() => window.steadiness.ready())
      if (!process.env.NO_HUD) await view.screenshot({ path: dir + '/' + location + '-hud.png' })
      for (const [label, delta, dt, rest] of [
        ['start', 0.00001, 16, false],
        ['rest', 0, 250, true],
        ['one', 0.014, 64, false],
        ['two', 0.007, 64, false],
        ['turn', 0, 64, false],
        ['settled', 0, 240, true],
        ['again', 0.002, 64, false],
        ['end', 0, 64, false],
        ['stop', 0, 280, true],
      ]) {
        const sample = await view.evaluate(
          async ({ eye, label, delta, dt, rest }) => {
            const lab = window.steadiness,
              w = window.w
            const tick = () => new Promise(requestAnimationFrame)
            lab.t ??= performance.now()
            lab.dt = dt
            lab.advance = rest ? 2 : 1
            w.me.yaw = eye[2] + delta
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
          { eye, label, delta, dt, rest },
        )
        if (!sample) throw Error('No capture ' + label + ' ' + JSON.stringify(errors))
        const { img, ...row } = sample
        await writeFile(
          dir + '/' + location + '-' + label + '.png',
          Buffer.from(img.split(',')[1], 'base64'),
        )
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
      await save(variant + '/' + location, { pressure, quality, width, height, samples, errors })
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
