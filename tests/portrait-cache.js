// With a fractional display scale the canvas crops partial physical pixels.
// A nearby guest uses a detail pass. Refreshing an offscreen guest afterwards
// must leave the room in the same place, including the browser-composited view.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const port = Number(process.env.PORT)
assert.ok(Number.isInteger(port) && port > 0, 'set PORT to the isolated local server')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 673, height: 379 },
    deviceScaleFactor: 1.5,
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(120000)
  await page.route('**/world.js', async (route) => {
    const response = await route.fetch()
    const body = (await response.text())
      .replace('nowInHouse = hooks.clock || Date.now', 'nowInHouse = () => 1797106500000')
      .replace('function photograph(enabled) {', '$& window.fresh = (window.fresh || 0) + 1;')
      .replace('displayPass(actorCopy)', '$&; window.portraits = (window.portraits || 0) + 1;')
    await route.fulfill({ response, body: body + '\nwindow.readyForPortrait = () => !pendingMaps' })
  })
  await page.goto('http://127.0.0.1:' + port)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.waitForFunction(() => window.fresh && window.readyForPortrait?.())
  const stats = () =>
    page.evaluate(() => ({
      draws: window.portraits,
      fresh: window.fresh,
      width: document.querySelector('#view').width,
      height: document.querySelector('#view').height,
    }))
  await page.evaluate(async () => {
    const w = await import('/world.js')
    w.placeMe(-8, 30.4)
    w.me.pitch = -0.1
  })
  await page.waitForFunction(() => window.portraits && window.readyForPortrait())
  await page.evaluate(async () => {
    await document.fonts.ready
    const w = await import('/world.js')
    if (!(await new Promise((done) => w.captureRoom(done)))) throw Error('No fresh room')
  })
  const before = await stats()
  assert.equal(before.width, 1009)
  assert.equal(before.height, 568)
  const frame = await page.screenshot()
  await page.evaluate(async () => {
    const w = await import('/world.js')
    // Behind the viewer, in the same room as Noor.
    w.people([{ id: 'arrival', x: -8, z: 32.5, color: 0, yaw: 0 }])
  })
  await page.waitForFunction((n) => window.portraits > n, before.draws)
  const after = await stats()
  assert.equal(after.fresh, before.fresh, 'must exercise the cached room')
  assert.ok(
    frame.equals(await page.screenshot()),
    'cached room moved while only an unseen guest changed',
  )
  assert.deepEqual(errors, [])
  console.log('Card Salon cached portrait matches the fresh browser frame', before, after)
} finally {
  await browser.close()
}
