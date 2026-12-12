// Reproducible renderer comparison in the real game. Only Playwright intercepts
// the module and installs measurement hooks. Nothing here ships to visitors.
import { chromium } from 'playwright-core'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const root = process.env.SHOTS || 'captures/render-lab'
const requested = process.argv.slice(2)
const samples = Number(process.env.SAMPLES || 18)
const locations = [
  ['arena', 0, 7.32, 0, 0.044],
  ['home', 23, 5.6, 1.571, 0],
  ['orangery', 0, 57.2, 0, 0.215],
]
const prefix = `
  window.audit={invalidate:()=>{renderVersion++}, phase:null, sample:null, serial:0, image:null,get pending(){return pendingMaps},get current(){return {room:oldRoom?.id, pending:pendingMaps, moving:inMotion}}}
  const pixel=new Uint8Array(4)
  function auditFrame(before, moving) {
    const probe=window.audit
    const gl=renderer.getContext()
    const cpu=performance.now()-before
    if(probe.phase) gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    const elapsed=performance.now()-before
    probe.sample={moving,limited:inMotion,pending:pendingMaps,room:oldRoom.id,
      indirect:!!built[oldRoom.id]?.userData.indirect,
      width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
      cpu,elapsed,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
      geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,
      heap:performance.memory?.usedJSHeapSize??null,software,
      depth:plate?.texture.type===T.HalfFloatType?'16F':'8'}
    if(probe.snap) {probe.image=renderer.domElement.toDataURL('image/png');probe.snap=false}
    probe.serial++
  }
`
function median(rows, key) {
  const a = rows.map((r) => r[key]).sort((a, b) => a - b)
  return +a[Math.floor(a.length / 2)].toFixed(3)
}
async function run(label) {
  assert.match(label, /^[\w-]+$/)
  const dir = join(root, label)
  mkdirSync(dir, { recursive: true })
  const file = label === 'release' ? 'public/world.js' : join(process.env.LAB || root, label + '.js')
  const original =
    label === 'control' && !process.env.LAB
      ? gunzipSync(readFileSync('tests/fixtures/world-control.js.gz')).toString('utf8')
      : readFileSync(file, 'utf8')
  const body =
    prefix +
    original
      .replace(/function frame\(now\) \{/, '$&\n const auditStart=performance.now()')
      .replace(/previousCast = guests/, 'auditFrame(auditStart,moving)\n $&')
  assert.ok(body.includes('auditFrame(auditStart,moving)'))
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: [
      '--no-sandbox',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--enable-precise-memory-info',
    ],
  })
  const problems = []
  const page = await browser.newPage({
    viewport: { width: 1088, height: 680 },
    reducedMotion: 'reduce',
  })
  page.on('pageerror', (e) => {
    console.error(e.message)
    problems.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text().slice(-500))
      problems.push(m.text().slice(-500))
    }
  })
  page.on('response', (r) => {
    if (r.status() >= 400) console.error(r.status(), r.request().method(), new URL(r.url()).pathname)
  })
  page.setDefaultTimeout(80000)
  await page.route('**/world.js', (r) => r.fulfill({ contentType: 'text/javascript', body }))
  const start = Date.now()
  const report = {
    label,
    sha256: createHash('sha256').update(original).digest('hex'),
    problems,
    results: [],
  }
  function update() {
    writeFileSync(join(dir, 'profile.json'), JSON.stringify(report, null, 2))
  }
  try {
    await page.goto(base, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#loading[hidden]', { state: 'attached' })
    report.startMs = Date.now() - start
    await page.waitForFunction(() => window.audit?.sample && !audit.pending)
    report.readyMs = Date.now() - start
    await page.keyboard.press('h')
    for (const location of locations) {
      const [id] = location
      const row = await page.evaluate(
        async ({ location, samples }) => {
          const w = await import('/world.js')
          const [id, x, z, yaw, pitch] = location
          const raf = () => new Promise(requestAnimationFrame)
          async function settle() {
            const limit = performance.now() + 75000
            for (let t = 0; performance.now() < limit; t++) {
              await raf()
              if (t > 4 && audit.sample.room === id && !audit.pending && !audit.sample.limited) return
            }
            throw Error('failed to settle ' + id + ' ' + JSON.stringify([audit.sample, audit.current]))
          }
          const start = performance.now()
          w.placeMe(x, z, yaw)
          w.me.pitch = pitch
          audit.phase = 'settled'
          await settle()
          const transition = performance.now() - start
          const atRest = audit.sample
          const frames = []
          // Traverse the same short, unobstructed segment. No cut crosses an
          // aperture during timing. Force submission to finish for each sample.
          audit.phase = 'walk'
          for (let k = -3; k < samples; k++) {
            const d = (0.85 * (4 + k)) / (samples + 4)
            w.me.x = x - d * Math.sin(yaw)
            w.me.z = z - d * Math.cos(yaw)
            w.me.yaw = yaw + 0.185 * Math.sin(d * 3.1)
            const s = audit.serial
            if (k === samples - 1) audit.snap = true
            const wall = performance.now()
            await raf()
            if (audit.serial === s || audit.sample.room !== id) throw Error('no live draw ' + id)
            if (k >= 0) frames.push({ ...audit.sample, interval: performance.now() - wall })
          }
          const travelImage = audit.image
          if (audit.snap || !travelImage) throw Error('missed moving image for ' + id)
          audit.phase = 'settled'
          await settle()
          // Equal bytes are a valid result. Require a fresh draw at rest.
          const last = audit.serial
          audit.snap = true
          audit.invalidate()
          await settle()
          const stillImage = audit.image
          audit.phase = null
          if (audit.snap || audit.serial === last || !stillImage || audit.sample.moving)
            throw Error('missed still image for ' + id)
          return { id, transition, atRest, frames, travelImage, stillImage, settled: audit.sample }
        },
        { location, samples },
      )
      for (const k of ['travelImage', 'stillImage']) {
        writeFileSync(join(dir, id + '-' + k + '.png'), Buffer.from(row[k].split(',')[1], 'base64'))
        delete row[k]
      }
      const measured = [row.atRest, ...row.frames, row.settled]
      assert.equal(row.frames.length, samples, 'incomplete walk ' + id)
      assert.ok(
        row.frames.every((frame) => frame.moving),
        'unexpected stationary frame ' + id,
      )
      assert.ok(
        measured.every((frame) => frame.indirect),
        'indirect light unavailable ' + id,
      )
      row.medians = Object.fromEntries(
        ['cpu', 'elapsed', 'calls', 'triangles', 'interval'].map((k) => [k, median(row.frames, k)]),
      )
      report.results.push(row)
      update()
      console.log(
        label,
        id,
        'wall',
        Date.now() - start,
        'median',
        JSON.stringify(row.medians),
        'settle',
        Math.round(row.settled.elapsed),
      )
      assert.deepEqual(problems, [])
      assert.equal(row.settled.width, 1088)
      assert.equal(row.settled.height, 680)
      assert.equal(row.frames.length, samples)
      const [w, h] = label === 'control' ? [644, 402] : [1088, 680]
      assert.ok(row.frames.every((f) => f.moving && f.width === w && f.height === h))
      if (label === 'release') assert.ok(row.frames.every((f) => !f.limited))
    }
    await page.keyboard.press('h')
    await page.keyboard.press('j')
    await page.waitForSelector('dialog[open], .folio, [data-do=watch]:visible, #modal:visible')
    await page.keyboard.press('Escape')
    report.journal = true
    assert.deepEqual(problems, [])
  } finally {
    update()
    await browser.close()
  }
}
let failures = 0
for (const label of requested.length ? requested : ['release']) {
  try {
    await run(label)
  } catch (e) {
    failures++
    console.error(label, e.message)
  }
}
if (failures) process.exitCode = 1
