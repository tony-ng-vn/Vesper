// The observer reads the actual wall mesh after rendering. Test both facing
// directions, a hidden-tab time jump, a minute tick and a graphics reset.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { houseTime } from '../public/horology.js'

const at = (time) => Date.parse('2026-12-12T' + time + ':00Z')
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const output = process.env.SHOTS || 'captures/clock'
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: +process.env.DPR || 1,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror', (e) => { console.error(e.message); errors.push(e.message) })
  page.on('requestfailed', (r) => console.error(r.url(),r.failure()))
  await page.addInitScript((t) => {
    window.houseTestTime = t
    localStorage.vesperPrefs = JSON.stringify({ muted: true, quality: 'fine' })
  }, at('16:08'))
  await page.route('**/main.js', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      body: (await response.text()).replace(
        /const clockNow = .*$/m,
        'const clockNow = () => window.houseTestTime',
      ),
    })
  })
  await page.route('**/world.js', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      body:
        (await response.text()) +
        '\nwindow.observeClock=()=>built.arena?.children.filter(o=>o.userData.dial).map(o=>{const d=o.userData.dial,p=o.geometry.attributes.position;return {face:d.face,version:p.version,angles:[0,1].map(hand=>{let x=0,y=0;for(let i=d.start+hand*d.count;i<d.start+(hand+1)*d.count;i++){x+=p.getX(i);y+=p.getY(i)-d.y} return Math.atan2(x*d.face,y)})}}) ',
    })
  })
  await page.goto(base)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.waitForFunction(() => window.observeClock()?.length === 2)
  async function check(time) {
    const target = houseTime(time)
    const dials = await page.evaluate(async (t) => {
      window.houseTestTime = t
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      return window.observeClock()
    }, time)
    assert.deepEqual(dials.map((x) => x.face).sort(), [-1, 1])
    for (const d of dials)
      for (let i = 0; i < 2; i++) {
        const diff = d.angles[i] - (i ? target.hand : target.hour)
        assert.ok(
          Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff))) < 0.00001,
          JSON.stringify([time, d]),
        )
      }
    return dials[0].version
  }
  const shot = async (name) => page.screenshot({ path: output + '/' + name + '.png' })
  const initial = await check(at('16:08'))
  await shot('first-sightline')
  assert.equal(await check(at('16:08') + 59000), initial)
  assert.equal(await check(at('16:09')), initial + 1)
  await page.evaluate(async () => {
    const w = await import('/world.js')
    w.placeMe(0, -4.7)
    w.me.pitch = 0.978
    document.body.classList.add('clean')
  })
  await check(at('16:09'))
  await shot('north')
  await check(at('21:30'))
  await shot('afternoon')
  await page.evaluate(async () => {
    const w = await import('/world.js')
    w.placeMe(0, 4.7, Math.PI)
    w.me.pitch = 0.978
  })
  await check(at('21:30'))
  await shot('south')
  await page.evaluate(() => document.body.classList.remove('clean'))
  await page.keyboard.press('m')
  await page.waitForSelector('#house-time')
  assert.equal(await page.locator('#house-time').innerText(), '3:30 PM CT')
  await page.evaluate((t) => (window.houseTestTime = t), at('21:31'))
  await page.waitForFunction(() => document.getElementById('house-time')?.textContent === '3:31 PM CT')
  await page.keyboard.press('Escape')
  const reset = await page.evaluate(() => {
    const gl = document.querySelector('#view').getContext('webgl2')
    const ext = gl.getExtension('WEBGL_lose_context')
    if (!ext) return false
    ext.loseContext()
    window.restoreClock = () => ext.restoreContext()
    return true
  })
  if (reset) {
    await page.waitForSelector('#roomAccess:visible')
    await page.evaluate(() => window.restoreClock())
    await page.waitForSelector('#view:visible')
    await check(at('21:31'))
    await shot('restored')
  }
  assert.deepEqual(errors, [])
  console.log('Two dials track shared time and the map. Reset exercised:', reset)
} finally {
  await browser.close()
}
