// Walk up to every named table on the room's real ground plane. Optional
// captures run against a disposable local build, with test camera access only.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { table, room, clear } from '../public/plan.js'
const dir = process.env.SHOTS || 'captures/tableviews'
mkdirSync(dir, { recursive: true })
const width = Number(process.env.WIDTH) || 880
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
  viewport: { width, height: Math.round(width * 0.625) },
  reducedMotion: 'reduce',
})
const issues = [],
  report = []
p.on('pageerror', (e) => issues.push(e.message))
p.setDefaultTimeout(150000)
await p.route('**/world.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()) +
      `
 window.inspectTable=(room,game)=>{
   const tableMesh=built[room]?.children.find(o=>o.userData.table?.id===game&&!o.userData.low)
   if(!tableMesh)return null
   const attr=tableMesh.geometry.attributes.position
   let low=Infinity,high=-Infinity
   for(let i=0;i<attr.count;i++){
      low=Math.min(low,attr.getY(i))
      high=Math.max(high,attr.getY(i))
   }
   return {low,high,vertices:attr.count,triangles:tableMesh.geometry.index.array.length/3,
     pending:pendingMaps,moving:inMotion,visible:tableMesh.visible,
     calls:renderer.info.render.calls,width:renderer.domElement.width,height:renderer.domElement.height}
 }
 `,
  })
})
try {
  await p.goto('http://127.0.0.1:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await p.keyboard.press('h')
  await p.waitForSelector('body.clean', { state: 'attached' })
  const ids =
    process.argv.length > 2
      ? process.argv.slice(2)
      : [
          'dice',
          'five',
          'mill',
          'lock',
          'relay',
          'cube',
          'goats',
          'scale',
          'gems',
          'hunt',
          'fence',
          'seven',
        ]
  for (const id of ids) {
    const t = table(id)
    const r = room(t.room)
    const d = t.radius + 0.64
    const a = [0.056, -0.232, 0.276, 1.57, 3.14, -1.57].find((a) =>
      clear(t.x + d * Math.sin(a), t.z + d * Math.cos(a), true),
    )
    assert.ok(a, id + ' reachable')
    const pos = [t.x + d * Math.sin(a), t.z + d * Math.cos(a), a, -Math.atan2(0.588, d)]
    const read = await p.evaluate(
      async ({ pos, room, id }) => {
        const w = await import('/world.js')
        w.placeMe(...pos)
        w.me.pitch = pos[3]
        let info
        for (let n = 0; n < 120; n++) {
          await new Promise(requestAnimationFrame)
          info = window.inspectTable(room, id)
          if (n > 5 && info && !info.pending && !info.moving) break
        }
        return info
      },
      { pos, room: r.id, id },
    )
    await p.screenshot({ path: dir + '/' + id + '.jpg', quality: 94 })
    report.push({ id, pos, read })
    console.log(id, read?.low, read?.high, read?.triangles)
    writeFileSync(dir + '/report.json', JSON.stringify({ report, issues }, null, 2))
    assert.ok(read?.visible && read.vertices > 0)
  }
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
