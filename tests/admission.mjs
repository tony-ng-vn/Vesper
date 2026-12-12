// Hold the initial HTTP handshake so the default camera has time to prepare.
// No game source changes or synthetic positions. Use the built-in chapter door.
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'
import { withHouse, chrome, save } from '../bench/local.mjs'

const browser = await chromium.launch({
  executablePath: chrome,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  await withHouse(async (conn) => {
    const page = await browser.newPage({viewport:{width:820,height:515}, reducedMotion:'reduce'})
    page.setDefaultTimeout(60000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const requests = []
    let admitted = false
    const gate = Promise.withResolvers()
    await page.route(/\/socket\.io\/\?.*transport=polling/, async route => {
      await gate.promise
      await route.continue().catch(()=>{})
    })
    page.on('request', request => {
      const u = new URL(request.url())
      if (u.origin !== conn.url) return
      if (u.pathname.startsWith('/materials/'))
        requests.push({admitted, path:u.pathname})
    })
    const loaded = page.waitForResponse('**/materials/ashlarNR2.webp')
    await page.goto(conn.url+'/#season-2', {waitUntil:'domcontentloaded'})
    await loaded
    await page.waitForTimeout(1900)
    const expected = page.waitForRequest('**/materials/bounce/horology.vgi')
    const pre = conn.snapshot()
    admitted = true
    gate.resolve()
    await expected
    await page.waitForFunction(async () => {
      const { me } = await import('/navigation.js')
      return me.x === -24 && me.z === 56.8
    })
    const chosen = await page.evaluate(async () => {
      const { me } = await import('/navigation.js')
      const { roomAt } = await import('/plan.js')
      return roomAt(me.x, me.z).id
    })
    const early = requests.filter(r=>!r.admitted && /^\/materials\/(?:fields|views|bounce|wear|baize|rooms|[a-z]+-bake)/.test(r.path))
    const report = {chosen,pre,early,requests,errors}
    await save('admission',report)
    console.log({chosen,pre,early,errors})
    assert.equal(chosen,'horology')
    assert.deepEqual(errors,[])
    assert.deepEqual(early,[])
  })
} finally {
  await browser.close()
}
