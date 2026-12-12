// Hold back the optional model pack, enter the real table, then deliver
// the pack while a seat is occupied. Context loss must leave the hand live.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = process.env.SHOTS || 'captures/slow'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 1024, height: 660 }, reducedMotion: 'reduce' })
p.setDefaultTimeout(80000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('ERR_ABORTED')) errors.push(m.text().slice(-360))
})
let release,
  kitRequests = 0,
  kitCompleted = false
const gate = new Promise((resolve) => {
  release = resolve
})
await p.route('**/materials/atelier.bin', async (route) => {
  kitRequests++
  await gate
  await route.continue().catch(() => {})
  kitCompleted = true
})
const floor = '**/materials/arena-bake.png'
let releaseMap,
  requested = false
const pendingMap = new Promise((resolve) => {
  releaseMap = resolve
})
await p.route(floor, async (route) => {
  requested = true
  await pendingMap
  await route.continue().catch(() => {})
})
const click = (s) => p.locator(s).first().click()
const shot = (file) =>
  p.screenshot({ path: dir + '/' + file + '.jpg', quality: 93, animations: 'disabled' })
const stats = {}
try {
  const start = Date.now()
  await p.goto('http://localhost:' + (process.env.PORT || 3000), { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('#roomAccess button[data-v=crown]:visible')
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  stats.controllableMs = Date.now() - start
  assert.ok(kitRequests > 0 && !kitCompleted)
  await click('#roomAccess [data-v=crown]')
  await p.waitForSelector('#seatPlace')
  assert.match(await p.innerText('#seatPlace'), /Chair/)
  await click('[data-v=practice]')
  await p.waitForSelector('.hand button.card')
  stats.inGameMs = Date.now() - start
  assert.equal(kitCompleted, false)
  release()
  await p.evaluate(async () => {
    await (
      await import('/world.js')
    ).workshopReady
  })
  await shot('first')
  await click('.hand button.card[data-v="3"]')
  await p.waitForSelector('.hand button.card[data-v="3"]', { state: 'detached' })
  assert.equal(await p.locator('.hand button.card').count(), 6)
  await p.evaluate(() => {
    const canvas = document.querySelector('#view')
    window.webglLost = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
    window.webglLost.loseContext()
  })
  await p.waitForTimeout(400)
  await click('.hand button.card[data-v="7"]')
  await p.waitForSelector('.hand button.card[data-v="7"]', { state: 'detached' })
  await p.evaluate(() => window.webglLost.restoreContext())
  await p.waitForTimeout(400)
  assert.deepEqual(
    await p.locator('.hand button.card').evaluateAll((list) => list.map((e) => e.dataset.v).sort()),
    ['1', '2', '4', '5', '6'],
  )
  await shot('after')
  for (const n of [1, 6, 4, 5, 2]) {
    const q = '.hand button.card[data-v="' + n + '"]'
    await click(q)
    await p.waitForSelector(q, { state: 'detached' })
  }
  await p.waitForSelector('.royal-result')
  await click('[data-do=review]')
  await p.waitForSelector('.record-turn')
  assert.match(await p.innerText('.record-turn'), /You played 3/)
  await click('[data-do=reviewStep][data-v="1"]')
  assert.match(await p.innerText('.record-turn'), /You played 7/)
  await click('.chronicle [data-do=interact]')
  await p.evaluate(() => {
    const view = document.getElementById('view')
    const watch = new MutationObserver(() => {
      if (view.hidden) return
      watch.disconnect()
      // Sample as soon as the canvas replaces Room view, while the drawing
      // buffer is still available. A later screenshot can miss a blank frame.
      const gl = view.getContext('webgl2')
      const rgb = [0.25, 0.5, 0.75].map((x) => {
        const pixel = new Uint8Array(4)
        gl.readPixels(view.width * x, view.height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        return [...pixel.slice(0, 3)].join(',')
      })
      window.firstView = { width: view.width, height: view.height, rgb }
    })
    watch.observe(view, { attributes: true, attributeFilter: ['hidden'] })
  })
  await click('[data-do=dismiss]')
  // The model is here but one room texture is still delayed. Keep real
  // controls and the backplate together even beyond the old 1.6 s cutoff.
  await p.waitForSelector('#roomAccess button[data-v=crown]:visible')
  await p.waitForTimeout(1900)
  assert.ok(requested)
  assert.equal(await p.isVisible('#view'), false)
  assert.ok(await p.isVisible('#backplate'))
  await click('#roomAccess [data-do=book]')
  await p.waitForSelector('#filter')
  const loadedMap = p.waitForResponse(floor)
  releaseMap()
  await loadedMap
  assert.ok(await p.isVisible('#filter'), 'loading the texture interrupted the journal')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#view:visible')
  stats.firstView = await p.evaluate(() => window.firstView)
  assert.equal(stats.firstView.width, 1024)
  assert.equal(stats.firstView.height, 660)
  assert.ok(new Set(stats.firstView.rgb).size > 1, 'uniform first canvas')
  assert.equal(await p.isVisible('#backplate'), false)
  await p.waitForSelector('#focus [data-do=interact]:visible')
  assert.match(await p.innerText('#focus'), /Crown & Ash/)
  assert.equal(await p.innerText('#status'), 'Exploring')
  await shot('returned')
  stats.kitRequests = kitRequests
  stats.completedMoves = 7
  console.log(
    'Passed, live deal before optional 3D kit, two moves across graphics loss, review, return to house.',
    stats,
  )
  assert.deepEqual(errors, [])
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-330), errors)
  throw e
} finally {
  release()
  releaseMap()
  writeFileSync(dir + '/report.json', JSON.stringify({ stats, errors }, null, 2))
  await browser.close()
}
