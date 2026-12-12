// Instrument only this test page. Simulate an ordinary approach, then inspect
// the four cardinal views and a full turn from an accessible seat in each room.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { rooms, clear } from '../public/plan.js'
const dir = process.env.SHOTS || 'captures/sweep'
const base = 'http://localhost:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
const issues = [],
  results = []
mkdirSync(dir, { recursive: true })
page.on('pageerror', (e) => issues.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') issues.push(m.text().slice(-500))
})
page.setDefaultTimeout(120000)
await page.route('**/world.js', async (r) => {
  const response = await r.fetch()
  await r.fulfill({
    response,
    body:
      (await response.text()) +
      `
 window.residentBuffers=()=>{
    const seen=new Set()
    let mesh=0, vertices=0, packed=0, index=0, culling=0
    for(const world of [scene,cast])world.traverse(obj=>{
       const g=obj.geometry
       if(!g||seen.has(g))return
       seen.add(g)
       const spans=obj.userData.chunks
       if(spans)culling+=spans.boxes.byteLength+spans.live.byteLength+(spans.source?.byteLength||0)
       for(const attr of Object.values(g.attributes))mesh+=attr.array.byteLength
       index+=g.index?.array.byteLength||0
       if(g.attributes.finish) {
         vertices+=g.attributes.finish.count
         for(const attr of Object.values(g.attributes))packed+=attr.array.byteLength
       }
    })
    return {vertices,packed,mesh,index,culling,rooms:Object.keys(built).length,oldBytes:vertices*40}
 }
 window.probeWorld=()=>({format:plate?.texture.type===T.HalfFloatType?'RGBA16F':'RGBA8',indirect:!!built[oldRoom.id]?.userData.indirect,pendingMaps,inMotion,width:renderer.domElement.width,height:renderer.domElement.height,triangles:renderer.info.render.triangles,draws:renderer.info.render.calls,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,heap:Math.round(performance.memory.usedJSHeapSize/1048576)})`,
  })
})
const shot = (file) =>
  page.screenshot({ path: dir + '/' + file + '.jpg', quality: 95, animations: 'disabled' })
try {
  const start = Date.now()
  await page.goto(base)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  console.log('Loaded in', Date.now() - start, 'ms')
  await shot('start')
  await page.keyboard.down('w')
  await page.waitForTimeout(710)
  await page.keyboard.up('w')
  await page.waitForTimeout(780)
  await page.keyboard.press('h')
  const includes = process.argv.slice(2)
  for (const r of rooms.filter((r) => !includes.length || includes.includes(r.id))) {
    const candidates = {
      home: [-1, 5.6, 1.57],
      dorm: [0, 0, 0.58],
      kitchen: [0, 1, 3.06],
      tunnel: [0, -6, 0],
      sky: [0, 7, 0.11],
      workshop: [0, 6, 0.15],
      exile: [0, 6, 0],
      scribe: [0, 7, 0.15],
      promenade: [0, 8.8, 0],
      orangery: [0, 8.9, 0],
    }
    const [a, b, yaw] = candidates[r.id] || [0, 7.32, 0]
    const point = [
      r.x + a,
      r.z + b,
      yaw,
      r.id === 'promenade'
        ? 0.16
        : r.id === 'orangery'
          ? 0.19
          : r.id === 'sky'
            ? 0.215
            : ['mint', 'horology'].includes(r.id)
              ? 0.117
              : 0.02,
    ]
    assert.ok(clear(point[0], point[1], true), r.id)
    const values = await page.evaluate(async (point) => {
      const w = await import('/world.js')
      w.placeMe(...point)
      w.me.pitch = point[3]
      const frame = () => new Promise(requestAnimationFrame)
      const settle = async () => {
        for (let i = 0; i < 240; i++) {
          await frame()
          if (i > 3 && !probeWorld().inMotion && !probeWorld().pendingMaps) return
        }
      }
      await settle()
      const rested = probeWorld(),
        times = []
      let prev = await frame()
      for (let i = 1; i <= 24; i++) {
        w.me.yaw = point[2] + (Math.PI * 2 * i) / 24
        const now = await frame()
        times.push(Math.round(now - prev))
        prev = now
      }
      const during = probeWorld()
      w.me.yaw = point[2]
      await settle()
      return { rested, during, settled: probeWorld(), times, buffers: residentBuffers() }
    }, point)
    await shot(r.id)
    results.push({ room: r.id, point, ...values })
    console.log(
      r.id,
      values.settled.width,
      values.settled.draws,
      values.settled.triangles,
      values.settled.heap,
      'MiB',
    )
    writeFileSync(dir + '/sweep.json', JSON.stringify({ results, issues }, null, 2))
    if (issues.length) throw Error(issues.join('\n'))
  }
} finally {
  await browser.close()
}
