import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const folder = process.env.SHOTS || 'captures/garden'
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const width = +(process.env.WIDTH || 1336)
const page = await browser.newPage({
  viewport: { width, height: Math.round((width * 9) / 16) },
  reducedMotion: 'reduce',
})
const errors = [],
  report = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message)
})
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text().slice(-720))
    console.error(errors.at(-1))
  }
})
page.on('response', (r) => {
  if (r.status() >= 400) console.log(r.status(), r.url())
})
page.setDefaultTimeout(110000)
await page.route('**/world.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()).replace(
        /const hdr\s*=/,
        process.env.SDR ? 'const hdr=false&&' : 'const hdr=',
      ) +
      `
 window.inspectArchitecture=()=>({format:plate?.texture.type===T.HalfFloatType?"RGBA16F":"RGBA8",indirect:!!built[oldRoom.id]?.userData.indirect,pendingMaps,moving:inMotion,width:renderer.domElement.width,height:renderer.domElement.height,triangles:renderer.info.render.triangles,draws:renderer.info.render.calls,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,heap:Math.round(performance.memory.usedJSHeapSize/1048576)})`,
  })
})
try {
  await page.goto('http://localhost:' + (process.env.PORT || 3000))
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.keyboard.press('h')
  const points = {
    arena: [0, 7.32, 0, 0.044],
    dial: [0, 5.07, 0, 0.339],
    lounge: [23, 5.6, 1.571, 0],
    library: [-24, 7.32, 0, 0.027],
    dome: [-24, 4.69, 0.71, 0.6],
    dorm: [48, 0, 0.58, 0.02],
    kitchen: [48, 25, 3.06, 0.008],
    range: [48, 26.23, 0.075, 0.039],
    council: [24, 31.32, 0, 0.02],
    screens: [26.3, 17.28, Math.PI + 0.47, 0.124],
    vault: [0, -64.68, 0, 0.083],
    approach: [0, 80.8, 0, 0.19],
    organ: [0, 57.2, 0, 0.215],
    gate: [-1.73, 67, -0.091, 0.3],
    terrace: [1.34, 75, 0.31, 0.066],
    garden: [4, 70, 2.81, 0.04],
    glass: [-0.1, 48, Math.PI, 0.417],
    loft: [-2.2, 51, -0.45, 0.52],
    aisle: [1.9, 55, -0.389, 0.052],
    clock: [-24, 55, 0.1, 0.13],
    mint: [24, 55, 0, 0.173],
    balance: [-4.12, 56.34, 0.324, -0.216],
    watch: [-28.12, 56.34, 0.324, -0.216],
    opal: [19.88, 56.34, 0.324, -0.216],
  }
  for (const [id, point] of Object.entries(points)) {
    if (process.argv[2] && !process.argv.slice(2).includes(id)) continue
    const sample = await page.evaluate(
      async ([point, width]) => {
        const w = await import('/world.js')
        if (width >= 1920) w.preferences({ quality: width >= 3840 ? 'print' : 'fine' })
        w.placeMe(...point)
        w.me.pitch = point[3]
        const start = performance.now()
        for (let k = 0; k < 160; k++) {
          await new Promise(requestAnimationFrame)
          if (k > 4 && !inspectArchitecture().moving && !inspectArchitecture().pendingMaps) break
        }
        return { ...inspectArchitecture(), ms: Math.round(performance.now() - start) }
      },
      [point, width],
    )
    await page.screenshot({ path: folder + '/' + id + '.jpg', quality: 96 })
    report.push({ id, point, ...sample })
    writeFileSync(folder + '/report.json', JSON.stringify({ report, errors }, null, 2))
    console.log(id, sample.width, sample.height, sample.triangles, sample.ms)
    assert.equal(sample.pendingMaps, 0, id + ' still loading')
    assert.equal(sample.moving, false, id + ' still moving')
    if (process.env.REQUIRE_GI === '1')
      assert.ok(sample.indirect, id + ' used fallback light, see report')
    if (errors.length > 1) break
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
