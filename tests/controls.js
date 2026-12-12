// Check keyboard and touch navigation, including direct arrival and
// manual interruption of a guided route. No game actions are injected.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const dir = process.env.SHOTS || 'captures/controls'
mkdirSync(dir, { recursive: true })
const flat = !!process.env.ROOMS
const page = await browser.newPage({
  viewport: flat ? { width: 390, height: 844 } : { width: 1240, height: 756 },
  hasTouch: flat,
})
page.setDefaultTimeout(65000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-360))
})
const click = (q) => page.locator(q).first().click()
const shot = async (name) => {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 95, animations: 'disabled' })
}
const stats = {}
if (flat)
  await page.addInitScript(() => {
    localStorage.vesperPrefs ??= JSON.stringify({ quality: 'rooms' })
  })
const ready = () => page.waitForSelector('#loading[hidden]', { state: 'attached' })
const camera = () =>
  page.evaluate(async (path) => ({ ...(await import(path)).me }), flat ? '/navigation.js' : '/world.js')
try {
  const start = Date.now()
  await page.goto('http://localhost:' + (process.env.PORT || 3000), { waitUntil: 'domcontentloaded' })
  await ready()
  stats.ready = Date.now() - start
  console.log('Control in', stats.ready, 'ms')
  await shot('enter')
  if (!flat) {
    const origin = await camera()
    for (const k of ['q', 'PageUp']) {
      await page.keyboard.down(k)
      await page.waitForFunction(
        async ([o, key]) => {
          const m = (await import('/world.js')).me
          return key === 'q' ? m.yaw > o.yaw + 0.025 : m.pitch > o.pitch + 0.025
        },
        [origin, k],
      )
      await page.keyboard.up(k)
    }
    await page.keyboard.press('Home')
    assert.equal((await camera()).pitch, 0)
  }
  await page.keyboard.press('m')
  await click('.floor [data-v=promenade]')
  await page.waitForSelector('[data-do=arrive]:visible')
  await shot('route')
  await click('[data-do=arrive]:visible')
  await page.waitForFunction(() => document.querySelector('#room').textContent === 'South Gardens')
  assert.ok((await camera()).z > 73)
  await click('#tools [data-do=settings]')
  await page.selectOption('#travel', 'direct')
  await page.selectOption('#motion', 'still')
  await shot('settings')
  await page.keyboard.press('Escape')
  await page.keyboard.press('m')
  const time = Date.now()
  await click('.floor [data-v=library]')
  await page.waitForFunction(() => document.querySelector('#room').textContent === 'The Library')
  stats.direct = Date.now() - time
  assert.ok((await camera()).x < -12)
  await page.keyboard.press('j')
  await page.fill('#filter', 'Eclipse')
  await click('.listing summary')
  await click('.listing [data-do=sit]')
  await page.waitForSelector('#modal:visible input')
  await shot('lock')
  assert.ok((await camera()).z > -60)
  await page.keyboard.press('Escape')
  await page.keyboard.press('j')
  await page.fill('#filter', 'Crown')
  await click('.journal details:has([data-v=crown]) summary')
  await click('.listing [data-do=sit][data-v=crown]')
  await page.waitForSelector('#skill')
  await page.keyboard.press('Tab')
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('#modal')))
  await click('[data-v=practice]')
  await page.waitForSelector('.hand .card')
  await shot('hand')
  await page.reload()
  await ready()
  assert.equal(await page.locator('.hand .card').count(), 7)
  assert.ok(await page.evaluate(() => document.body.classList.contains('still-motion')))
  assert.deepEqual(errors, [])
  console.log('Passed', stats)
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(-320), errors)
  throw e
} finally {
  writeFileSync(dir + '/report.json', JSON.stringify({ stats, errors }, null, 2))
  await browser.close()
}
