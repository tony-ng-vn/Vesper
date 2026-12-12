// Capture the same reachable camera points for every design iteration.
// This instruments one test response only. Run against a fresh local house.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { room, clear } from '../public/plan.js'
const views = {
  arena: [0, 7.32, 0, 0.039],
  'arena-crown': [0, 3.06, 0, -0.294],
  'arena-candle': [2.62, 1.796, 1.09, -0.28],
  home: [-1, 5.6, 1.571, 0],
  'home-north': [0, 3, 0, 0.04],
  'home-detail': [-1.99, 5.6, 1.571, -0.219],
  'home-door': [-10.6, 0, -1.81, 0.018],
  'home-plate': [6, -8.67, 0, 0.021],
  dorm: [0, 0, 0.58, 0.02],
  'dorm-bed': [-6, 3.34, Math.PI, 0.034],
  'dorm-door': [-10, 0, -1.692, 0.096],
  'dorm-trunk': [0, 7.17, -1.873, -0.087],
  kitchen: [0, 1, 3.06, 0.008],
  'kitchen-range': [0, 2.23, 0.075, 0.039],
  'kitchen-detail': [-2.57, 3.65, 3.02, -0.161],
  'kitchen-wall': [3.07, -6.57, -0.719, 0.088],
  library: [0, 7.32, 0, 0.02],
  'library-door': [10.17, 0, 1.786, 0.14],
  'library-look': [0, 4.69, 0.71, 0.6],
  'library-plate': [6, -8.33, 0, 0.023],
  council: [0, 7.32, 0, 0.02],
  'council-door': [9.7, 0, 1.57, 0.068],
  'council-south': [2.3, -6.72, Math.PI + 0.47, 0.124],
}
const chosen = process.argv.slice(2)
for (const name of chosen) assert.ok(Object.hasOwn(views, name), 'Unknown camera ' + name)
const width = +(process.env.WIDTH || 1120)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--disable-dev-shm-usage',
  ],
})
const p = await browser.newPage({
  viewport: { width, height: Math.round((width * 10) / 16) },
  reducedMotion: 'reduce',
})
const dir = process.env.SHOTS || 'captures/furnish'
const issues = [],
  report = []
mkdirSync(dir, { recursive: true })
p.on('pageerror', (e) => {
  console.error(e)
  issues.push(e.message)
})
p.on('console', (m) => {
  if (m.type() === 'error') {
    console.error(m.text().slice(0, 300))
    issues.push(m.text().slice(0, 300))
  }
})
p.setDefaultTimeout(150000)
await p.route('**/world.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()) +
      `
  window.inspectDecor=id=>{
    const assets = built[id]?.children.filter(o=>o.geometry.attributes.finish && !o.userData.low && !o.userData.basic && !o.userData.chairs) || []
    const total = field => assets.reduce((n,m)=>n+field(m),0)
    return {moving:inMotion,pendingMaps,indirect:!!built[id]?.userData.indirect,width:renderer.domElement.width,height:renderer.domElement.height,
       draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,
       vertices:total(m=>m.geometry.attributes.position.count),
       roomTriangles:total(m=>m.geometry.index.array.length)/3,
       travelTriangles:total(m=>m.geometry.userData.primary || m.geometry.index.array.length)/3,
       heap:Math.round(performance.memory.usedJSHeapSize/1048576)}
  }`,
  })
})
try {
  await p.goto('http://127.0.0.1:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await p.keyboard.press('h')
  await p.waitForSelector('body.clean', { state: 'attached' })
  for (const [name, [x, z, yaw, pitch]] of Object.entries(views)) {
    if (chosen.length && !chosen.includes(name)) continue
    const r = room(name.split('-')[0])
    const point = [r.x + x, r.z + z, yaw, pitch]
    assert.ok(clear(...point.slice(0, 2)), name + ' is out of bounds')
    const sample = await p.evaluate(
      async ([point, id, width]) => {
        const w = await import('/world.js')
        if (width >= 1920) w.preferences({ quality: width >= 3200 ? 'print' : 'fine' })
        w.placeMe(...point)
        w.me.pitch = point[3]
        const started = performance.now()
        let reading
        for (let n = 0; n < 180; n++) {
          await new Promise(requestAnimationFrame)
          reading = inspectDecor(id)
          if (n >= 6 && !reading.moving && !reading.pendingMaps) break
        }
        return { ...reading, ms: Math.round(performance.now() - started) }
      },
      [point, r.id, width],
    )
    await p.screenshot({ path: dir + '/' + name + '.jpg', quality: 96 })
    report.push({ name, point, ...sample })
    console.log(name, sample.draws, sample.roomTriangles, sample.ms)
    writeFileSync(dir + '/report.json', JSON.stringify({ report, issues }, null, 2))
    assert.equal(sample.moving, false)
    assert.equal(sample.pendingMaps, 0)
    assert.ok(sample.roomTriangles > 5000)
    assert.deepEqual(issues, [])
  }
} finally {
  await browser.close()
}
