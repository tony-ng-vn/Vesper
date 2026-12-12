// Capture every live table from a reachable standing point. Optional source
// variants and a local atlas are Playwright response fixtures only.
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { room, table, tables, tableArrival, clear, level, sight } from '../public/plan.js'
const dir = process.env.SHOTS || 'captures/lighting'
const width = Number(process.env.WIDTH) || 768
const height = width >= 3000 ? 2160 : Math.round(width * 0.625)
const choices = process.argv.slice(2)
const ids = choices.length ? choices : [...tables.map((t) => t.id), 'promenade']
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--disable-dev-shm-usage',
  ],
})
const p = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
const issues = [],
  report = []
mkdirSync(dir, { recursive: true })
p.on('pageerror', (e) => {
  console.error(e)
  issues.push(e.message)
})
p.on('console', (m) => {
  if (m.type() === 'error') {
    console.error(m.text().slice(0, 500))
    issues.push(m.text().slice(0, 500))
  }
})
p.setDefaultTimeout(240000)
if (process.env.PALACE)
  await p.route('**/palace.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: readFileSync(process.env.PALACE, 'utf8') }),
  )
if (process.env.ART)
  await p.route('**/art.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: readFileSync(process.env.ART, 'utf8') }),
  )
if (process.env.SWAP)
  await p.route('**/sample/*/*.webp', (route) => {
    const key = new URL(route.request().url()).pathname.split('/')
    if (!['128', '192', '256', '384'].includes(key[2]) || !/^[a-z]+\.webp$/.test(key[3]))
      throw Error('Invalid source')
    return route.fulfill({
      contentType: 'image/webp',
      body: readFileSync(process.env.SWAP + '/game-' + key[2] + '/' + key[3]),
    })
  })
if (process.env.ATLAS)
  await p.route('**/materials/baize/*.webp', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()
    return route.fulfill({
      contentType: 'image/webp',
      body: readFileSync(process.env.ATLAS + '/' + name),
    })
  })
await p.route('**/world.js', async (route) => {
  const response = await route.fetch()
  const src = process.env.WORLD ? readFileSync(process.env.WORLD, 'utf8') : await response.text()
  await route.fulfill({
    response,
    body:
      src +
      `
window.changeChart=async(id,res)=>{
 const group=built[id], field=id==='arena'?'parquet':'feltLight'
 const t=group.userData.full.uniforms[field]
 if(!res) t.value=null
 else {
  t.value=await sampler.loadAsync('/sample/'+res+'/'+id+'.webp')
  t.value.anisotropy=software?1:4
 }
 renderVersion++
 for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)
 return t.value?.image.height||0
}
window.detailFrame=(id,key)=>{
 const group=built[id]
 const model=group?.children.find(o=>o.userData.table?.id===key&&!o.userData.low)
 const maps=group?.userData.maps
 const buf=renderer.domElement
 return {
 moving:inMotion,pending:pendingMaps,full:!!model?.visible,
 uv:model?.geometry.attributes.uv?.array.byteLength||0,
 atlas:maps?.baize?.image?.height || 0, bounce:!!group?.userData.indirect,
 eye:cam.position.toArray(),yaw:cam.rotation.y,pitch:cam.rotation.x,
 width:buf.width,height:buf.height,
 draws:renderer.info.render.calls,triangles:renderer.info.render.triangles
 }
}
`,
  })
})
try {
  await p.goto('http://127.0.0.1:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await p.keyboard.press('h')
  await p.waitForSelector('body.clean', { state: 'attached' })
  for (const id of ids) {
    const t = table(id)
    const r = t ? room(t.room) : room(id)
    let pos
    if (t) {
      const a = tableArrival(id)
      assert(a)
      // Stand next to the front rail, offset a little to reveal the sides.
      const angle = [a.yaw + 0.17, a.yaw - 0.17, a.yaw, Math.PI, Math.PI / 2, -Math.PI / 2].find(
        (angle) => {
          const x = t.x + Math.sin(angle) * (t.radius + 0.75),
            z = t.z + Math.cos(angle) * (t.radius + 0.75)
          return clear(x, z, true) && sight({ x, z }, t, r)
        },
      )
      const d = t.radius + 0.75
      assert(Number.isFinite(angle))
      pos = [
        t.x + Math.sin(angle) * d,
        t.z + Math.cos(angle) * d,
        angle,
        -Math.atan2(id === 'seal' ? 0.31 : 0.73, d),
      ]
    } else if (id === 'promenade') pos = [0, 80.25, 0, 0.104]
    else throw new Error('No camera at ' + id)
    assert(clear(pos[0], pos[1], true))
    const read = await p.evaluate(
      async ({ pos, id, room, width }) => {
        const w = await import('/world.js')
        if (width >= 3000) w.preferences({ quality: 'print' })
        w.placeMe(...pos)
        w.me.pitch = pos[3]
        const time = performance.now()
        let state,
          ok = 0
        for (let j = 0; j < 160; j++) {
          await new Promise(requestAnimationFrame)
          state = window.detailFrame(room, id)
          if (j >= 3 && !state.moving && !state.pending && (id === 'promenade' || state.full)) {
            if (++ok >= 2) break
          } else ok = 0
        }
        return { ...state, ms: Math.round(performance.now() - time) }
      },
      { pos, id, room: r.id, width },
    )
    if (width >= 3000) await p.screenshot({ path: dir + '/' + id + '.png' })
    else await p.screenshot({ path: dir + '/' + id + '.jpg', quality: 95 })
    if (process.env.SWAP) {
      for (const size of [0, 128, 192, 256, 384]) {
        if (size === read.atlas) continue
        const swapped = await p.evaluate(([room, size]) => window.changeChart(room, size), [r.id, size])
        assert.equal(swapped, size)
        await p.screenshot({ path: dir + '/' + id + '-' + size + '.png' })
        console.log('compared', id, size)
      }
    }
    report.push({ id, room: r.id, pos, ...read })
    console.log(id, r.id, read.atlas, read.uv, read.width, read.height, read.eye[1], read.ms)
    writeFileSync(dir + '/report.json', JSON.stringify({ report, issues }, null, 2))
    assert.deepEqual(issues, [])
    assert(!read.moving && !read.pending)
    if (t) assert(read.full)
    if (process.env.ATLAS && t && !['seal', 'crown'].includes(id)) assert(read.uv > 0 && read.atlas > 0)
    if (width >= 3000) assert(read.width === 3840 && read.height === 2160)
    assert(Math.abs(read.eye[1] - level(...pos) - 1.81) < 0.2)
  }
} finally {
  await browser.close()
}
