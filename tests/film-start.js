// Local, disposable house. Only the lesson assets are intercepted.
import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright-core'
import { servers } from './continuity-fixture.js'

test('A lesson outage leaves the table, written rules and keyboard available', async (t) => {
  const host = await servers(t, 'sqlite')()
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-webgl', '--mute-audio'],
  })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(60000)
  const errors = [],
    requests = []
  page.on('pageerror', (error) => errors.push(error.message))
  const gate = Promise.withResolvers()
  const stalled = Promise.withResolvers()
  let blocked = 'player.js'
  await page.route('**/lessons/player.*', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)
    requests.push(name)
    if (name === blocked) return route.fulfill({ status: 503, body: '' })
    if (blocked === 'stalled' && name === 'player.js') await stalled.promise
    if (blocked === 'hold' && name === 'player.js') await gate.promise
    await route.continue()
  })
  const press = (key) => page.keyboard.press(key)
  const ready = () => page.waitForSelector('#loading[hidden]', { state: 'attached' })
  const watch = page.locator('[data-do=watch]')
  const retry = page.getByRole('button', { name: 'Retry film' })
  const clock = () =>
    page.waitForFunction(() => document.querySelector('.filmhead p')?.textContent.includes('∶'))
  await page.goto(host.url)
  await ready()
  assert.deepEqual(requests, [])
  await press('e')
  await watch.focus()
  await page.keyboard.down('Enter')
  await retry.waitFor()
  // Holding Enter to open the guide must not keep retrying a failed request.
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await retry.waitFor()
  assert.equal(requests.filter((name) => name === 'player.js').length, 1)
  assert.match(await page.innerText('dialog[open]'), /highest card wins crowns/i)
  assert.match(await page.innerText('dialog[open] [role=status]'), /unavailable/i)
  await press('Escape')
  await page.waitForSelector('dialog[open]', { state: 'detached' })
  assert.ok(await watch.evaluate((el) => el === document.activeElement))

  // Play with another guest while the stylesheet is down. The real turn
  // clock follows the written rules into the recovered film.
  blocked = 'player.css'
  const peer = await host.open()
  await page.click('[data-v=private]')
  peer.sendAction('join', { code: await page.innerText('.code') })
  await page.click('.royal-bar [data-do=rules]')
  await watch.click()
  await retry.waitFor()
  await clock()
  assert.ok(await retry.evaluate((el) => el === document.activeElement))
  // Let long rules scroll independently of the clock and controls.
  await page.setViewportSize({ width: 568, height: 320 })
  assert.ok(await page.locator('dialog[open]').evaluate((el) => el.scrollHeight <= el.clientHeight + 1))
  await page.setViewportSize({ width: 360, height: 640 })
  // Keep this request outstanding until a fresh retry starts playback.
  blocked = 'stalled'
  await press('Enter')
  await page.getByText('Loading film…').waitFor()
  await retry.waitFor()
  blocked = null
  await press('Enter')
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.25)
  stalled.resolve()
  await clock()
  assert.equal(await page.locator('dialog[open]').count(), 1)
  await press('c')
  await page.waitForSelector('.chapters nav button')
  await press('Escape')
  await press('Escape')
  await page.waitForSelector('video', { state: 'detached' })
  assert.ok(await watch.evaluate((el) => el === document.activeElement))
  await page.click('.rules [data-do=rules]')
  peer.act('1')
  await page.locator('.hand button[data-v="7"]').press('Space')
  await page.waitForSelector('.reveal')
  assert.equal(await page.locator('.hand button').count(), 6)

  // A slow script must never reopen a film over a newly settled result.
  blocked = 'hold'
  await page.reload()
  await ready()
  await page.click('.royal-bar [data-do=rules]')
  await watch.click()
  await page.getByText('Loading film…').waitFor()
  peer.sendAction('resign')
  await page.waitForSelector('.royal-result')
  gate.resolve()
  await page.waitForSelector('dialog.film', { state: 'attached' })
  assert.equal(await page.locator('dialog[open],video').count(), 0)
  await page.click('[data-do=review]')
  await page.waitForSelector('.record-turn')
  assert.deepEqual(errors, [])
})
