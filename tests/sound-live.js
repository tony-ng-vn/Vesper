// Exercise user gestures and the real output graph. No gain is copied to a
// recording server. Only a test-page analyser sees the audio.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
async function meter(page) {
  await page.addInitScript(() => {
    // Keep the original signal path. Add one silent branch for a meter.
    const begin = AudioBufferSourceNode.prototype.start
    window.strikes = []
    window.gestures = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && Math.abs(this.buffer.duration - 15.897755) < 0.005)
        window.strikes.push(args[1])
      if (this.buffer?.sampleRate === 24000) window.gestures.push(this.buffer.duration)
      return begin.apply(this, args)
    }
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (target, ...rest) {
      if (target === this.context.destination) {
        const meter = this.context.createAnalyser()
        meter.fftSize = 2048
        connect.call(this, meter)
        window.meter = meter
      }
      return connect.call(this, target, ...rest)
    }
    window.readPeak = () => {
      const meter = window.meter
      if (!meter) return -1
      const samples = new Float32Array(meter.fftSize)
      meter.getFloatTimeDomainData(samples)
      return samples.reduce((a, b) => Math.max(a, Math.abs(b)), 0)
    }
  })
}
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const errors = [],
    fetched = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (r) => {
    if (r.url().includes('/materials/audio/')) fetched.push([r.url().split('/').pop(), r.status()])
  })
  await meter(page)
  const set = async (id, value) => {
    const slider = page.locator('[data-mix="' + id + '"]')
    await slider.fill(String(value))
    assert.equal(await slider.inputValue(), String(value))
    assert.equal(await slider.evaluate((el) => el.nextElementSibling.textContent), value + '%')
  }
  const silent = async (name) => {
    await page.waitForTimeout(320)
    const level = await page.evaluate(() => readPeak())
    assert.equal(level, 0, name)
    console.log(name, level)
  }
  const hear = async (name) => {
    await page.waitForFunction(() => readPeak() > 0.0001, null, { timeout: 6000 })
    console.log(name, await page.evaluate(() => readPeak()))
  }
  const ready = () => page.waitForSelector('#loading[hidden]', { state: 'attached' })
  const click = async (q) => page.locator(q).first().click()
  const waitBank = async (name) =>
    page.waitForFunction(
      (name) =>
        performance
          .getEntriesByType('resource')
          .some((r) => r.name.endsWith('/materials/audio/' + name + '.mp3') && r.responseEnd > 0),
      name,
    )
  await page.goto(base)
  await ready()
  // Simulate an older browser. A network update or script-generated
  // event must not open the device before the first real gesture.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'userActivation', { value: undefined, configurable: true })
    document.dispatchEvent(new Event('pointerdown'))
  })
  await page.waitForTimeout(110)
  assert.equal(await page.evaluate(() => readPeak()), -1)
  assert.deepEqual(fetched, [])
  await page.locator('#tools [data-do=settings]').first().tap()
  await hear('first action')
  await waitBank('objects-short')
  await waitBank('spaces-hall')
  assert.deepEqual(fetched.map(([name]) => name).sort(), ['objects-short.mp3', 'spaces-hall.mp3'])
  assert.equal(await page.locator('[data-mix=guests]').inputValue(), '100')
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    const sliders = await page.locator('[data-mix]').evaluateAll((inputs) =>
      inputs.map((input) => {
        const field = input.getBoundingClientRect()
        const name = input.previousElementSibling.getBoundingClientRect()
        const value = input.nextElementSibling.getBoundingClientRect()
        return (
          name.left >= 0 &&
          name.right <= field.left &&
          field.width >= 52 &&
          field.right <= value.left &&
          value.right <= innerWidth + 1
        )
      }),
    )
    assert.deepEqual(sliders, [true, true, true, true], 'mix at ' + width)
  }
  await set('guests', 0)
  await set('ambience', 0)
  await set('effects', 0)
  await page.waitForTimeout(1200)
  await silent('zero sliders')
  await set('music', 62)
  await waitBank('ivory')
  await hear('music only')
  await click('#modal [data-do=sound]')
  await silent('mute')
  await set('effects', 58)
  await set('ambience', 54)
  await silent('edit while muted')
  await click('#modal [data-do=sound]')
  await hear('unmute')
  await page.keyboard.press('Escape')
  const visibility = (hidden) =>
    page.evaluate((hidden) => {
      if (hidden) Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      else delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await visibility(true)
  await silent('document hidden')
  await visibility(false)
  await hear('visible again')
  await click('#roomAccess [data-v=crown]')
  await click('#modal [data-do=watch]')
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.33)
  await silent('house during narration')
  await visibility(true)
  await page.waitForFunction(() => document.querySelector('video')?.paused)
  await visibility(false)
  await silent('paused lesson after returning')
  assert.equal(await page.locator('video').evaluate((v) => v.paused), true)
  await page.keyboard.press('Escape')
  await hear('after lesson')
  await page.reload()
  await ready()
  await click('#tools [data-do=settings]')
  for (const [id, value] of Object.entries({ effects: 58, ambience: 54, guests: 0, music: 62 })) {
    const input = page.locator('[data-mix="' + id + '"]')
    assert.equal(await input.inputValue(), String(value))
    assert.ok(await input.getAttribute('aria-label'))
  }
  await hear('recovered mix')
  await waitBank('objects-short')
  await page.keyboard.press('Escape')
  await click('#roomAccess [data-v=crown]')
  await click('[data-v=practice]')
  await page.waitForSelector('.hand button')
  await page.waitForFunction(() => strikes.some((offset) => offset > 0.005))
  await page.evaluate(() => {
    window.strikes = []
  })
  await click('.hand button[data-v="7"]')
  await page.waitForFunction(() => strikes.some((offset) => offset > 0.005 && offset < 1.06))
  await page.waitForFunction(() => !document.querySelector('.hand button[data-v="7"]'))
  console.log('The first played rank triggered a paper cue.')
  await click('[data-do=confirmResign]')
  await click('[data-do=resign]')
  assert.ok(fetched.every(([, status]) => status === 200 || status === 304))
  assert.deepEqual(errors, [])
  console.log('Game mix, settings, lesson ducking and saved sliders passed.')
  await page.close()

  // Two independent guests should both hear the server-acknowledged clap.
  // The organ belongs to the guest who requests it.
  async function inOrangery() {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
    p.on('pageerror', (error) => errors.push(error.message))
    await meter(p)
    await p.goto(base + '/#season-1')
    await p.waitForSelector('#loading[hidden]', { state: 'attached' })
    await p.locator('#tools [data-do=settings]').tap()
    await p.locator('[data-mix=ambience]').fill('0')
    await p.keyboard.press('Escape')
    await p.waitForFunction(() => readPeak() === 0)
    return p
  }
  const guest = await inOrangery()
  const listener = await inOrangery()
  const tap = (selector) => guest.locator(selector).first().tap()
  const menu = async () => {
    await guest.keyboard.press('g')
    await guest.locator('[data-do=music]').waitFor()
  }
  await menu()
  await tap('[data-do=perform][data-v=clap]')
  for (const p of [guest, listener]) {
    await p.waitForFunction(() => gestures.some((duration) => Math.abs(duration - 1.94) < 0.001))
  }
  await listener.waitForFunction(() => readPeak() > 0.001)
  await menu()
  await tap('[data-do=music]')
  await guest.waitForTimeout(2700)
  await guest.waitForFunction(() => readPeak() > 0.017)
  await listener.waitForFunction(() => readPeak() === 0)
  assert.equal(await listener.evaluate(() => readPeak()), 0)
  await listener.close()
  await menu()
  assert.match(await guest.locator('[data-do=music]').innerText(), /Stop recital/i)
  await tap('[data-do=music]')
  await guest.waitForFunction(() => readPeak() === 0)
  await menu()
  await tap('[data-do=music]')
  await guest.waitForTimeout(1400)
  await guest.waitForFunction(() => readPeak() > 0.017)
  await tap('#roomAccess [data-v=scale]')
  await tap('[data-do=watch]')
  await guest.waitForFunction(() => document.querySelector('video')?.currentTime > 0.35)
  assert.equal(await guest.evaluate(() => readPeak()), 0)
  await guest.keyboard.press('Escape')
  await guest.locator('video').waitFor({ state: 'detached' })
  await guest.keyboard.press('Escape')
  await menu()
  assert.match(await guest.locator('[data-do=music]').innerText(), /First Light/i)
  assert.deepEqual(errors, [])
  console.log('Applause, private organ, stop, replay and lesson isolation passed.')
} finally {
  await browser.close()
}
