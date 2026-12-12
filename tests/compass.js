// Exercise the shipped HUD in a real browser. Separate main-thread costs
// from full scene draws by holding projection constant during the heading sweep.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const url = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const chrome = process.env.CHROME || '/usr/bin/chromium'
const output = process.env.SHOTS || 'captures/compass'
const browser = await chromium.launch({
  executablePath: chrome,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 896, height: 552 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(65000)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  await page.addInitScript(() => {
    localStorage.vesperPrefs = JSON.stringify({ quality: 'speed', muted: true })
  })
  await page.route('**/main.js', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      body:
        (await response.text()) +
        '\nwindow.compassTrial=(yaw)=>{me.yaw=yaw;frame(0,roomAt(me.x,me.z))}\n',
    })
  })
  await page.goto(url)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.waitForSelector('#compass div i')
  await page.evaluate(() => document.fonts.ready)
  await mkdir(output, { recursive: true })
  await page.screenshot({ path: output + '/hud.png' })
  const results = await page.evaluate(() => {
    const tape = document.querySelector('#compass div')
    const focus = document.querySelector('#focus')
    const observer = new MutationObserver(() => {})
    observer.observe(tape, { childList: true, subtree: true })
    const original = focus.getBoundingClientRect
    let measures = 0
    focus.getBoundingClientRect = function () {
      measures++
      return original.call(this)
    }
    const measure = (angle) => {
      const center = document.getElementById('compass').getBoundingClientRect()
      window.compassTrial(-angle * (Math.PI / 180))
      const labels = [...tape.querySelectorAll('.dir')].map((i) => {
        const b = i.getBoundingClientRect()
        return {
          label: i.textContent,
          error: (b.left + b.width / 2 - center.x - center.width / 2) / center.width,
        }
      })
      return labels.sort((a, b) => Math.abs(a.error) - Math.abs(b.error))[0]
    }
    const samples = [-720, -360, -45, 0, 45, 90, 135, 180, 225, 270, 315, 359.75, 360, 360.25, 720].map(
      (deg) => ({ deg, ...measure(deg) }),
    )
    const trials = []
    for (let n = 0; n < 9; n++) {
      observer.takeRecords()
      measures = 0
      const start = performance.now()
      for (let i = 0; i < 360; i++) window.compassTrial(-i * (Math.PI / 180))
      // Include the terminal layout even if every intermediate frame cached it.
      tape.getBoundingClientRect()
      const ms = performance.now() - start
      const changes = observer
        .takeRecords()
        .reduce((k, r) => k + r.addedNodes.length + r.removedNodes.length, 0)
      trials.push({ ms, changes, measures })
    }
    observer.disconnect()
    focus.getBoundingClientRect = original
    window.compassTrial(0)
    return { samples, trials }
  })
  const { trials, samples } = results
  results.median = trials.slice(2).sort((a, b) => a.ms - b.ms)[3]
  assert.deepEqual(issues, [])
  await writeFile(output + '/hud.json', JSON.stringify(results, null, 2))
  console.log(results.median, samples.slice(-5))
  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  for (const p of samples) {
    assert.equal(p.label, directions[((Math.round(p.deg / 45) % 8) + 8) % 8])
    assert.ok(
      Math.abs(p.error + (p.deg - Math.round(p.deg / 45) * 45) * 0.0076) < 0.0007,
      JSON.stringify(p),
    )
  }
  // Check the same wrap in real frames. The overlay must follow the camera
  // even when a caller never explicitly asks the HUD to redraw.
  await page.evaluate(async () => {
    const w = await import('/world.js')
    for (const angle of [359.75, 360.25, 405, 360]) {
      w.me.yaw = (-angle * Math.PI) / 180
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      const rect = document.querySelector('#compass').getBoundingClientRect()
      const middle = rect.x + rect.width / 2
      const target = angle === 405 ? 'NE' : 'N'
      const expected = middle - (angle - Math.round(angle / 45) * 45) * 0.0076 * rect.width
      if (
        ![...document.querySelectorAll('#compass .dir')].some((e) => {
          const b = e.getBoundingClientRect()
          return e.textContent === target && Math.abs(b.x + b.width / 2 - expected) < 0.1
        })
      )
        throw Error('Bearing drift at ' + angle)
    }
  })
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
