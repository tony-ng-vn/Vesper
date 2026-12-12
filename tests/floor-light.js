// Simulate a slow CDN at the actual Card Salon arrival, with time of day
// held steady. Compare the player's own camera before and after the map.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'

const port = Number(process.env.PORT)
assert.ok(Number.isInteger(port) && port > 0, 'set PORT to the isolated local server')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
let release
const slow = new Promise((resolve) => {
  release = resolve
})
try {
  const page = await browser.newPage({
    viewport: { width: 960, height: 540 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  let held = false
  await page.route('**/materials/cards-bake.png', async (r) => {
    held = true
    await slow
    await r.continue()
  })
  await page.route('**/world.js', async (r) => {
    const response = await r.fetch()
    const body = (await response.text()).replace(
      'nowInHouse = hooks.clock || Date.now',
      'nowInHouse = () => 1797106500000',
    )
    await r.fulfill({
      response,
      body:
        body +
        '\nwindow.lightingReady = n => backdrop && pendingMaps === n && (n === 0 || built.cards?.userData.indirect)',
    })
  })
  await page.goto('http://127.0.0.1:' + port)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.waitForFunction(() => window.lightingReady?.(0))
  await page.evaluate(async () => {
    const w = await import('/world.js')
    // Sample a walking arrival. Direct map jumps now deliberately wait
    // for the visible texture and have their own stalled-request test.
    Object.assign(w.me, { x: -2.5673, z: 18.178, yaw: -0.48551, pitch: -0.12889 })
    window.framesRGB = []
    window.expose = async () => {
      const blob = await new Promise(w.captureRoom)
      if (!blob) throw new Error('Room photograph failed')
      const bitmap = await createImageBitmap(blob)
      const c = new OffscreenCanvas(bitmap.width, bitmap.height)
      const ctx = c.getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      framesRGB.push(ctx.getImageData(0, 0, c.width, c.height).data)
      return c.convertToBlob().then(async (b) => {
        const reader = new FileReader()
        const done = new Promise((ok) => {
          reader.onload = () => ok(reader.result)
        })
        reader.readAsDataURL(b)
        return done
      })
    }
  })
  const shot = async (name, pending) => {
    await page.waitForFunction((n) => window.lightingReady(n), pending)
    const uri = await page.evaluate(() => window.expose())
    if (process.env.SHOTS) {
      mkdirSync(process.env.SHOTS, { recursive: true })
      writeFileSync(process.env.SHOTS + '/' + name + '.png', Buffer.from(uri.split(',')[1], 'base64'))
    }
  }
  await shot('arriving', 1)
  assert.ok(held, 'The delayed texture must actually have been requested')
  release()
  await shot('settled', 0)
  const report = await page.evaluate(() => {
    const [a, b] = framesRGB
    if (a.length !== 960 * 540 * 4 || b.length !== a.length) throw Error('Unexpected buffer')
    let sum = 0,
      large = 0,
      signal = 0
    for (let i = 0; i < a.length; i += 4) {
      const r = Math.abs(a[i] - b[i]),
        g = Math.abs(a[i + 1] - b[i + 1]),
        blue = Math.abs(a[i + 2] - b[i + 2])
      sum += r + g + blue
      if (Math.max(r, g, blue) > 50) large++
      if (b[i] > 100) signal++
    }
    return { mean: sum / (960 * 540 * 3), large, signal }
  })
  console.log('Card Salon floor arriving under the camera', report)
  assert.deepEqual(errors, [])
  assert.ok(report.signal > 10000, 'empty or dark photographs cannot pass')
  assert.ok(report.mean < 5 && report.large < 1000, 'arrival flashes when the shadow map loads')
} finally {
  release()
  await browser.close()
}
