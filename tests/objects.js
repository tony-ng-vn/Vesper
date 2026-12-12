// Use a disposable local save. Exercise real server state and private records,
// a bookmark, a narrator, a wardrobe and supper from a touch screen.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const url = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl', '--disable-gpu'],
})
const phone = { width: 390, height: 844 }
const p = await b.newPage({ viewport: phone, hasTouch: true, reducedMotion: 'reduce' })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(20000)
async function shot(name) {
  if (shots)
    await p.screenshot({ path: shots + '/' + name + '.jpg', quality: 92, animations: 'disabled' })
}
const tap = (sel) => p.locator(sel).first().tap()
const close = async () => {
  await p.keyboard.press('Escape')
  await p.waitForSelector('#hud:visible')
}
const visit = async (id) => {
  await tap('#roomAccess [data-do=map]')
  await tap('[data-do=visit][data-v="' + id + '"]')
  await p.waitForSelector('#roomAccess [data-do=object][data-v="' + id + '"]')
}
const inspect = async (id, fromMenu = false) => {
  if (fromMenu) await p.keyboard.press('g')
  await tap((fromMenu ? '.life-panel' : '#roomAccess') + ' [data-do=object][data-v="' + id + '"]')
  await p.waitForSelector(id === 'kitchen' ? '.tray' : '.artefact')
  const location = await p.evaluate(async (id) => {
    const { me } = await import('/world.js')
    const { objectIn } = await import('/objects.js')
    const { roomAt, distance, clear } = await import('/plan.js')
    const point = objectIn(id)
    return {
      room: roomAt(me.x, me.z).id,
      clear: clear(me.x, me.z),
      d: distance(me, point),
      yaw: Math.cos(me.yaw - Math.atan2(me.x - point.x, me.z - point.z)),
    }
  }, id)
  assert.ok(
    location.room === id && location.clear && location.d <= 2.15 && location.yaw > 0.98,
    JSON.stringify(location),
  )
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H2')
  await shot(id)
  console.log(id, location)
}
async function checkSize(name) {
  for (const [width, height] of [
    [1280, 800],
    [320, 568],
    [568, 320],
  ]) {
    await p.setViewportSize({ width, height })
    const bad = await p.evaluate(() =>
      [...document.querySelectorAll('.artefact,.carving,.artefact .stack,.artefact button')]
        .filter((x) => x.clientWidth && x.scrollWidth > x.clientWidth + 1)
        .map((x) => x.tagName + ' ' + x.textContent),
    )
    assert.deepEqual(bad, [], name + ' ' + width)
    const clipped = await p.evaluate(() => {
      const panel = document.querySelector('.artefact')
      return [...panel.querySelectorAll('.stack .btn')].some((button) => {
        const b = button.getBoundingClientRect()
        return b.height < 44 || b.bottom > panel.getBoundingClientRect().bottom
      })
    })
    assert.equal(clipped, false, name + ' touch controls at ' + width)
    await shot(name + '-' + width)
  }
  await p.setViewportSize(phone)
}
try {
  await p.goto(url)
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await tap('#tools [data-do=settings]')
  await p.selectOption('#travel', 'direct')
  await close()

  await visit('scribe')
  await inspect('scribe')
  await checkSize('scribe')
  await tap('[data-do=recentDecision]')
  await p.waitForSelector('.chronicle h2:text("A blank scroll")')
  await close()

  await visit('library')
  await inspect('library', true)
  await checkSize('library')
  assert.equal(await p.getAttribute('.artefact [data-do=watch]', 'data-v'), 'cipher')
  await tap('.artefact [data-do=book]')
  await tap('[data-mark=crown]')
  await close()
  await p.keyboard.press('e')
  await p.waitForSelector('.artefact [data-do=watch][data-v=crown]')
  await shot('bookmark')
  await tap('.artefact [data-do=watch]')
  await p.waitForFunction(() => {
    const v = document.querySelector('dialog[open] video')
    return v && v.readyState >= 2 && v.currentSrc.includes('/crown.mp4')
  })
  await p.keyboard.press('Escape')
  await tap('.artefact [data-do=sit]')
  await tap('[data-v=practice]')
  for (let n = 1; n <= 7; n++) {
    await tap('.regalia [data-do=act][data-v="' + n + '"]')
  }
  await tap('.regalia [data-do=dismiss]')
  await visit('scribe')
  await inspect('scribe', true)
  await tap('[data-do=recentDecision]')
  await p.waitForSelector('.record-turn')
  assert.match(await p.innerText('.review-nav'), /Move 7 of 7/)
  assert.match(await p.innerText('.record-turn'), /You played 7/)
  await shot('decision')
  await close()

  await visit('dorm')
  await inspect('dorm')
  await checkSize('dorm')
  await tap('.artefact [data-do=wardrobe]')
  await tap('[data-do=wear][data-v="6"]')
  await p.waitForSelector('[data-do=wear][data-v="6"][aria-pressed=true]')
  await close()
  await visit('kitchen')
  await inspect('kitchen')
  assert.equal(await p.locator('.tray [data-do=serve]').count(), 4)
  await tap('.tray [data-do=serve][data-v=cake]')
  await tap('#roomAccess [data-do=life]')
  await tap('.carrying [data-do=sip]')
  await p.waitForSelector('#toast:text("You finish")')
  await p.waitForTimeout(2300) // Finish the eating gesture before ordering again.
  await p.keyboard.press('g')
  await tap('[data-do=seating]')
  await tap('[data-do=place][data-v=supper-3]')
  await p.waitForSelector('#roomAccess [data-do=service]')
  await p.keyboard.press('e')
  await p.waitForSelector('.tray [data-do=orderTray]')
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H2')
  await close()
  await tap('#roomAccess [data-do=service]')
  assert.equal(await p.locator('.tray [data-do=orderTray]').count(), 4)
  assert.equal(await p.locator('.tray [data-do=serve]').count(), 0)
  await shot('tray')
  await tap('.tray [data-do=orderTray][data-v="tea/supper-3"]')
  await tap('#roomAccess [data-do=life]')
  await tap('.carrying [data-do=sip]')
  await p.waitForSelector('#toast:text("You take a sip")')
  assert.match(await p.innerText('#roomAccess .rested'), /Dining chair 3/)
  await tap('#roomAccess [data-do=rise]')
  assert.deepEqual(errors, [])
  console.log('Passed room objects, narrator, bookmark, private decision, wardrobe and seated tray.')
} catch (e) {
  await shot('error')
  console.error(errors, (await p.innerText('body')).slice(-500))
  throw e
} finally {
  await b.close()
}
