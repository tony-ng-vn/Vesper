// A pending outline is local feedback. It must survive a suppressed packet
// and a reconnect without creating a second move or claiming a sealed rank.
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl', '--disable-gpu'],
})
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  reducedMotion: 'reduce',
})
const mate = await browser.newPage({ viewport: { width: 1200, height: 760 }, reducedMotion: 'reduce' })
p.setDefaultTimeout(16000)
mate.setDefaultTimeout(16000)
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
mate.on('pageerror', (e) => errors.push(String(e)))
const shot = async (name) => {
  if (!process.env.SHOTS) return
  mkdirSync(process.env.SHOTS, { recursive: true })
  await p.screenshot({ path: process.env.SHOTS + '/' + name + '.png', animations: 'disabled' })
}
const card = (n) => '.hand button[data-v="' + n + '"]'
const busy = '.tabletop [data-do=act][aria-busy=true]'
const check = async (n) => {
  await p.waitForSelector(busy)
  assert.equal(await p.locator(busy).count(), 1)
  assert.equal(await p.locator(busy).getAttribute('data-v'), String(n))
  await p.waitForSelector('.royal-prompt:text("Awaiting confirmation")')
  assert.ok(await p.locator('#timer').textContent())
  assert.equal(await p.locator('.sealed,.tabletop[data-phase=sealed]').count(), 0)
}
const answer = async (rank) => {
  await p.waitForSelector('.regalia[data-phase=sealed]')
  assert.equal(await p.locator(busy).count(), 0)
  assert.equal(await p.locator('.ivory.sealed').count(), 1)
  assert.equal(await mate.locator('.ivory.sealed, .tabletop [aria-busy=true]').count(), 0)
  await mate.click(card(rank))
}
const after = async (round, count) => {
  await p.waitForSelector('.royal-caption:has-text("Round ' + round + ' of 7")')
  await p.waitForSelector('.regalia[data-phase=turn]')
  assert.equal(await p.locator(busy).count(), 0)
  assert.equal(await p.locator('.hand button').count(), count)
}
try {
  // Test the existing local Socket.IO connection. Intercept only this page's
  // next action, leaving all server validation and retry code in use.
  await p.addInitScript(() => {
    const send = WebSocket.prototype.send
    const test = (window.delivery = { ready: false, pause: false, drop: false, actions: 0 })
    WebSocket.prototype.send = function (message) {
      if (message === '5') test.ready = true // Engine.IO upgrade to WebSocket
      if (typeof message === 'string' && message.includes('"verb":"act"')) {
        test.actions++
        if (test.drop) {
          test.drop = false
          this.close()
          return
        }
        if (test.pause) {
          test.pause = false
          test.release = () => send.call(this, message)
          return
        }
      }
      return send.call(this, message)
    }
  })
  const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
  await p.goto(base)
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await p.click('#tools [data-do=settings]')
  await p.selectOption('#travel', 'direct')
  await p.click('.close')
  await p.tap('#roomAccess [data-v=crown]')
  await p.tap('[data-v=private]')
  const code = await p.innerText('.code')
  await mate.goto(base + '/#join=' + code)
  await mate.click('[data-do=acceptLink]')
  await mate.waitForSelector(card(7))
  await p.waitForSelector(card(7))
  await p.waitForFunction(() => delivery.ready)
  await p.evaluate(() => (delivery.pause = true))
  await p.tap(card(7))
  await check(7)
  await shot('card-pending')
  await p.tap(card(2))
  await check(7)
  assert.equal(await p.evaluate(() => delivery.actions), 1)
  await p.tap('.royal-bar [data-do=rules]')
  await p.tap('.rules [data-do=rules]')
  await check(7)
  await p.evaluate(() => delivery.release())
  await answer(6)
  await after(2, 6)
  assert.equal(await p.locator(card(7)).count(), 0)

  await p.evaluate(() => (delivery.drop = true))
  await p.tap(card(2))
  await check(2)
  await answer(5)
  await after(3, 5)
  // A retry can travel in the initial HTTP poll before the socket upgrades.
  // The private review below verifies the committed count on either path.
  assert.equal(await p.evaluate(() => delivery.drop), false)
  assert.equal(await p.locator(card(2)).count(), 0)
  await shot('card-recovered')
  await p.tap('[data-do=confirmResign]')
  await p.tap('[data-do=resign]')
  await p.tap('[data-do=review]')
  await p.waitForSelector('.record-turn')
  assert.match(await p.innerText('.review-nav'), /Move 1 of 2/)
  assert.match(await p.innerText('.record-turn'), /You played 7/)
  await p.tap('[data-do=reviewStep][data-v="1"]')
  assert.match(await p.innerText('.record-turn'), /You played 2/)
  assert.deepEqual(errors, [])
  console.log(
    'Confirmed two moves after one withheld action, a conflicting tap, a rules detour and one dropped connection.',
  )
} catch (e) {
  console.error(errors, (await p.innerText('body')).slice(-500))
  await shot('failed')
  throw e
} finally {
  await browser.close()
}
