// Exercise the public controls. No position overrides, database fixtures or
// socket helpers. Works against both the local house and Vercel.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const mobile = !!process.env.MOBILE,
  flat = !!process.env.ROOMS
const dir = process.env.SHOTS || 'captures/journey'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    ...(flat ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
const p = await browser.newPage({
  viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 820 },
  hasTouch: mobile,
  reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce',
})
const errors = [],
  log = []
p.setDefaultTimeout(110000)
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-480))
})
p.on('response', (r) => {
  if (r.status() >= 400) console.error(r.status(), r.url())
})
const start = Date.now()
async function shot(label) {
  const metrics = await p.evaluate(() => ({
    room: document.querySelector('#room')?.textContent,
    resolution: [document.querySelector('canvas')?.width, document.querySelector('canvas')?.height],
    viewport: [innerWidth, innerHeight],
    heap: Math.round(performance.memory.usedJSHeapSize / 1048576),
    title: document.title,
  }))
  console.log(label, metrics.room, Date.now() - start)
  log.push({ label, ...metrics, ms: Date.now() - start })
  await p.screenshot({ path: dir + '/' + label + '.jpg', quality: 96 })
}
const click = (q) => p.locator(q).first().click()
const ready = () => p.waitForSelector('#loading[hidden]', { state: 'attached' })
const waitPlace = (name) =>
  p.waitForFunction(
    (name) =>
      document.querySelector('#room')?.textContent === name &&
      !document.body.innerText.includes('Stop walking'),
    name,
  )
async function journal(season, id) {
  await p.keyboard.press('j')
  await p.selectOption('#whichSeason', String(season))
  assert.ok((await p.locator('.journal details').count()) > 5)
  await click('.journal details:has([data-v="' + id + '"]) summary')
  await shot('journal-' + season)
  await click('.journal [data-do=sit][data-v="' + id + '"]')
  await p.waitForSelector('.players')
  assert.match(await p.innerText('#modal'), new RegExp('Season ' + season, 'i'))
}
try {
  await p.goto(base.replace(/\/$/, '') + '/#gardens')
  await ready()
  await waitPlace('South Gardens')
  await shot('garden')
  if (flat) await click('#roomAccess [data-v=orangery]')
  else if (mobile || process.env.AUTO) await click('#focus button')
  else {
    await p.keyboard.down('w')
    await p.waitForFunction(() => document.querySelector('#room').textContent === 'The Orangery')
    await p.keyboard.up('w')
  }
  await waitPlace('The Orangery')
  await p.waitForTimeout(flat ? 160 : 1800)
  await shot('inside')
  await journal(1, 'scale')
  await shot('seat')
  await click('[data-do=watch]')
  await p.waitForFunction(() => document.querySelector('video')?.currentTime > 1)
  await p.locator('video').evaluate((v) => {
    v.currentTime = 10
    v.pause()
  })
  await p.waitForFunction(() => !document.querySelector('video').seeking)
  await shot('film')
  await p.keyboard.press('Escape')
  await click('[data-v=practice]')
  for (let j = 0; j < 5; j++) {
    await p.waitForSelector('[data-do=act]')
    const hint = await p.innerText('.tabletop')
    const readings = (await p.locator('.grid .cell').allTextContents()).map(Number)
    const mark = (readings[2] + readings[8] - readings[5]) / 2
    assert.ok(mark >= 1 && mark <= 8, JSON.stringify(readings))
    if (!j) await shot('balance')
    await click('[data-do=act][data-v="' + mark + '"]')
    await p.waitForFunction((h) => document.querySelector('.tabletop')?.innerText !== h, hint)
  }
  await p.waitForSelector('[data-do=review]')
  await shot('result')
  await click('[data-do=review]')
  await p.waitForSelector('.record-turn')
  await shot('analysis')
  const before = await p.innerText('.record-score')
  const readings = (await p.locator('.record-board span').allTextContents()).map(Number)
  const mark = (readings[2] + readings[8] - readings[5]) / 2
  await click('[data-do=rehearse]')
  assert.equal(await p.locator('.record-turn .chosen,.record-score,.lesson-tip').count(), 0)
  await shot('retry')
  await p.getByRole('button', { name: String(mark), exact: true }).click()
  await p.getByText('Correct on retry', { exact: true }).waitFor()
  assert.equal(await p.innerText('.record-score'), before)
  await shot('solution')
  await click('.chronicle [data-do=interact]')
  await click('[data-do=dismiss]')
  await p.waitForSelector('#hud:visible')
  await journal(2, 'bells')
  await shot('exchange')
  await click('.close')
  await journal(3, 'ledger')
  await shot('horizon')
  await click('.close')
  await p.keyboard.press('m')
  await p.waitForSelector('.floor')
  await shot('map')
  await click('.floor [data-v=promenade]')
  await waitPlace('South Gardens')
  await p.waitForTimeout(1200)
  await shot('return')
  assert.deepEqual(errors, [])
  console.log(
    'Passed the promenade, hall, lesson, five balance questions, review, three seasons and walk home',
  )
} catch (e) {
  await shot('problem').catch(() => {})
  console.error(errors)
  throw e
} finally {
  writeFileSync(dir + '/journey.json', JSON.stringify({ log, errors }, null, 2))
  await browser.close()
}
