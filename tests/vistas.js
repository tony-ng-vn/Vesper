// Compare an ordinary heading down the long gallery with distant LOD on
// and off. Camera, room geometry, lighting and pixel resolution stay fixed.
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { clear } from '../public/plan.js'
const folder = process.env.SHOTS || 'captures/vistas'
mkdirSync(folder, { recursive: true })
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const width = Number(process.env.WIDTH || 1366)
const p = await b.newPage({
  viewport: { width, height: Math.round((width * 9) / 16) },
  reducedMotion: 'reduce',
})
const errors = [],
  report = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-400))
})
p.setDefaultTimeout(80000)
await p.route('**/world.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()).replace(
        /!visible\s*&&\s*throughGalleries/,
        'window.roomsOn && !visible && throughGalleries',
      ) +
      `
 import { placeMe } from './navigation.js'
   window.vistaProbe=()=>({pendingMaps,inMotion,count:distant.size,loaded:[...distant].filter(([id,m])=>m.visible).map(([id])=>id),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,buffer:[renderer.domElement.width,renderer.domElement.height]})
 window.setVista=(x,z,yaw,enabled)=>{window.roomsOn=enabled;placeMe(x,z,yaw);me.pitch=.012;renderVersion++}
 `,
  })
})
try {
  const requested = []
  p.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/materials/views/')) requested.push(path.split('/').pop())
  })
  await p.goto('http://localhost:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await p.keyboard.press('h')
  await p.waitForFunction(() => window.vistaProbe?.().count > 0)
  // At the Grand Arena on Auto the four adjacent rooms already have
  // full geometry. Fetching their proxy again wastes a third of the set.
  for (const id of ['library', 'home', 'prison', 'cards'])
    assert.ok(!requested.includes(id + '.vst'), 'redundant near-room request for ' + id)
  assert.ok(requested.includes('tunnel.vst'))
  for (const [id, x, z, yaw, expected] of [
    ['north', 24, 31.3, 0, 'death'],
    ['angles', 25.81, 30.6, 0.06, 'death'],
    ['east', -24, 0, -Math.PI / 2, 'home'],
    ['side', 33, 30, 0, null],
    ['locked', 0, -17, 0, null],
  ]) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue
    assert.ok(clear(x, z), id + ' blocked')
    for (const enable of expected ? [false, true] : [true]) {
      const m = await p.evaluate(
        async ([x, z, yaw, enable]) => {
          setVista(x, z, yaw, enable)
          for (let i = 0; i < 100; i++) {
            await new Promise(requestAnimationFrame)
            if (i > 5 && !vistaProbe().inMotion && !vistaProbe().pendingMaps) break
          }
          return vistaProbe()
        },
        [x, z, yaw, enable],
      )
      report.push({ id, enable, ...m })
      console.log(id, enable, m.loaded, m.calls, m.triangles)
      if (enable && expected) assert.ok(m.loaded.includes(expected), id + ' missing ' + expected)
      if (!enable || id === 'side') assert.deepEqual(m.loaded, [])
      assert.ok(!m.loaded.includes('vault'))
      await p.screenshot({ path: folder + '/' + id + (enable ? '-with' : '-without') + '.png' })
    }
  }
  assert.deepEqual(errors, [])
} finally {
  writeFileSync(folder + '/report.json', JSON.stringify({ errors, report }, null, 2))
  await b.close()
}
