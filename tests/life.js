// Visit the house from ordinary controls. A second guest on another browser
// profile checks each chair and shared action from the outside.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = process.env.SHOTS || 'captures/life'
const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const three = !!process.env.SHOW3D
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    ...(three ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--disable-webgl']),
  ],
})
const issues = [],
  events = []
async function enter(width, height, flat) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(three ? 65000 : 18000)
  page.on('pageerror', (e) => {
    issues.push(e.message)
    console.log('error', e.message.slice(0, 200))
  })
  if (flat)
    await page.addInitScript(() => {
      const old = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind === 'webgl2' ? null : old.call(this, kind, ...args)
      }
    })
  await page.goto(base)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.click('#tools [data-do=settings]')
  await page.selectOption('#travel', 'direct')
  await page.click('.close')
  return page
}
async function shot(p, id) {
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(three ? 650 : 200)
  await p.screenshot({ path: dir + '/' + id + '.jpg', quality: 94 })
  events.push(id)
  console.log(id)
}
const doAction = (p, verb, val) =>
  p
    .locator('[data-do="' + verb + '"]' + (val ? '[data-v="' + val + '"]' : ''))
    .filter({ visible: true })
    .first()
    .click()
const house = async (p) => {
  await doAction(p, 'life')
  await p.waitForSelector('.life-panel')
}
const chair = (p, id) =>
  p.waitForFunction(
    (id) =>
      document.querySelector('#status')?.textContent === 'Seated' &&
      [...document.querySelectorAll('[data-do=rise]')].some((e) => e.offsetWidth),
    id,
  )
let a, b
try {
  a = await enter(1366, 800, false)
  b = await enter(390, 844, true)
  await house(a)
  await shot(a, 'actions')
  await doAction(a, 'seating')
  await shot(a, 'places')
  await doAction(a, 'place', 'crown-1')
  await chair(a)
  await shot(a, 'seated')
  await house(b)
  await doAction(b, 'seating')
  await b.waitForSelector('[data-v=crown-1]:disabled')
  await shot(b, 'reserved')
  await doAction(b, 'place', 'crown-5')
  await chair(b)
  await shot(b, 'opposite')
  if (three) {
    await a.waitForTimeout(1600)
    await shot(a, 'two')
    const download = a.waitForEvent('download')
    await house(a)
    await doAction(a, 'photograph')
    await (await download).saveAs(dir + '/snapshot.jpg')
  }
  await house(b)
  await doAction(b, 'perform', 'wave')
  await b.waitForSelector('#toast:text("You wave")')
  await shot(b, 'waving')
  await doAction(a, 'rise')
  await a.waitForSelector('#status:text("Exploring")')
  await house(b)
  await doAction(b, 'seating')
  await b.waitForSelector('button[data-v=crown-1]:enabled')
  await b.click('.close')
  await doAction(b, 'rise')
  await b.waitForSelector('#status:text("Exploring")')
  await house(b)
  await doAction(b, 'service')
  await shot(b, 'counters')
  await doAction(b, 'counter', 'home-tea')
  await b.waitForSelector('.tray')
  await shot(b, 'tea')
  await doAction(b, 'serve', 'tea')
  await b.waitForSelector('#toast:text("Jasmine tea")')
  await house(b)
  await shot(b, 'carrying')
  await doAction(b, 'perform', 'toast')
  await b.waitForSelector('#toast:text("You raise")')
  await house(b)
  await doAction(b, 'seating')
  await doAction(b, 'place', 'sofa-3')
  await chair(b)
  await shot(b, 'fireside')
  await house(b)
  await doAction(b, 'sip')
  await b.waitForSelector('#toast:text("You take a sip")')
  await b.keyboard.press('c')
  await b.waitForSelector('#status:text("Exploring")')
  for (const [id, w, h] of [
    ['narrow', 320, 568],
    ['wide', 568, 320],
    ['tablet', 768, 1024],
  ]) {
    await b.setViewportSize({ width: w, height: h })
    await house(b)
    await shot(b, id)
    assert.equal(
      await b.evaluate(() => {
        const panel = document.querySelector('.life-panel')
        return panel.scrollWidth > panel.clientWidth + 1
      }),
      false,
    )
    await b.keyboard.press('Escape')
  }
  await b.setViewportSize({ width: 390, height: 844 })
  await b.keyboard.press('g')
  await doAction(b, 'service')
  if (!(await b.locator('.tray').count())) await doAction(b, 'counter', 'kitchen-tea')
  await doAction(b, 'serve', 'cake')
  await b.waitForSelector('#toast:text("Honey cake")')
  await house(b)
  await doAction(b, 'sip')
  await b.waitForSelector('#toast:text("You finish")')
  await shot(b, 'cake')
  assert.deepEqual(issues, [])
  console.log('Completed two guest actions with seat release, tea, cake and three extra widths.')
} catch (e) {
  for (const [k, page] of [a, b].entries()) {
    if (page) {
      await shot(page, 'failed' + k)
      console.log((await page.locator('body').innerText()).slice(0, 460))
    }
  }
  throw e
} finally {
  writeFileSync(dir + '/result.json', JSON.stringify({ events, issues }, null, 2))
  await browser.close()
}
