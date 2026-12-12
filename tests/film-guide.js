// Exercise the real media and controls in a standalone lesson. The two
// deliberately failed requests are intercepted only in this page context.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium, webkit } from 'playwright-core'

const url =
  (process.env.GAME_URL || 'http://127.0.0.1:' + (process.env.PORT || 3000)) + '/lessons/index.html'
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: webkit.executablePath() })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox', '--disable-gpu', '--mute-audio'],
    })
const errors = []
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  hasTouch: true,
  isMobile: true,
})
const shot = (name) => shots && page.screenshot({ path: shots + '/' + name + '.jpg', quality: 93 })
const press = (key) => page.keyboard.press(key)
const $ = (s) => page.locator(s)
const video = $('video')
const steady = () =>
  page.waitForFunction(() => {
    const clip = document.querySelector('video')
    return clip?.readyState >= 2 && !clip.seeking
  })
const mode = () =>
  video.evaluate((v) => [v.volume, v.muted, ...Array.from(v.textTracks, (t) => t.mode)])
const close = async () => {
  await $('.vp-close').click()
  await video.waitFor({ state: 'detached' })
}
page.on('pageerror', (e) => errors.push(String(e)))
try {
  await page.goto(url)
  await $('#shelf [data-id="crown"]').click()
  await steady()
  await video.evaluate((v) => {
    v.pause()
    if (v.addTextTrack) v.addTextTrack('captions', 'Example').mode = 'showing'
  })
  const initial = await mode()
  await $('.vp-slider input').focus()
  await page.keyboard.down('c')
  await page.keyboard.down('c')
  await page.keyboard.up('c')
  assert.equal(await $('.chapters').isVisible(), true)
  assert.equal(await $('.vp-bar').evaluate((bar) => bar.inert), true)
  await $('.vp-rates input:checked').focus()
  for (const rate of [0.75, 0.5]) {
    await press('ArrowLeft')
    assert.equal(await video.evaluate((v) => v.playbackRate), rate)
    assert.equal(await $('.vp-current-rate').textContent(), rate + '×')
  }
  await press('Escape')
  assert.equal(await $('.vp-slider input').evaluate((s) => document.activeElement === s), true)
  for (const [key, time] of [
    ['Home', 0],
    ['Shift+ArrowRight', 1],
    ['ArrowRight', 6],
    ['Shift+ArrowLeft', 5],
    ['ArrowLeft', 0],
    ['Shift+ArrowLeft', 0],
    ['End', await video.evaluate((v) => v.duration)],
    ['Home', 0],
  ]) {
    await press(key)
    await steady()
    const current = await video.evaluate((v) => v.currentTime)
    assert.ok(Math.abs(current - time) < 0.1, key + ' sought ' + current)
  }
  await press('Shift+Slash')
  assert.equal(await $('.vp-keys').evaluate((el) => el.open), true)
  await press('Escape')
  // Cross a real cut at half speed and ensure the caption is on media time.
  await page.evaluate(() => {
    document.querySelector('video').currentTime = entries.find((g) => g.id === 'crown').times[1] - 0.35
  })
  await steady()
  await press('Space')
  await page.waitForFunction(() => {
    const game = entries.find((g) => g.id === 'crown')
    const v = document.querySelector('video')
    return (
      !v.paused &&
      v.currentTime >= game.times[1] &&
      document.querySelector('.vp-copy').textContent === game.parts[1]
    )
  })
  assert.equal(await video.evaluate((v) => v.playbackRate), 0.5)
  assert.deepEqual(await mode(), initial)
  await close()
  console.log('Keyboard, half-speed transition, focus, volume and captions passed')

  // The gallery normally contains chapter data. Pass only its game fields,
  // as the live match does, and simulate two independent interrupted loads.
  let outage = true
  let chapters = 0
  await page.route('**/chapters.json', (route) =>
    chapters++ === 0 ? route.fulfill({ status: 503, body: '' }) : route.continue(),
  )
  await page.route('**/crown.mp4', (route) =>
    outage ? route.fulfill({ status: 503, body: '' }) : route.continue(),
  )
  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => {
    const { id, name, rules } = entries.find((g) => g.id === 'crown')
    player.show({ id, name, rules }, { muted: true, clock: true })
  })
  await $('.vp-error').waitFor()
  assert.equal(await $('.vp-slider input').isDisabled(), true)
  assert.equal(await $('.vp-track div').evaluate((bar) => bar.clientWidth), 0)
  assert.equal(await $('.vp-play').getAttribute('aria-label'), 'Play')
  assert.equal(await video.evaluate((v) => v.muted), true)
  await shot('unavailable')
  await $('.vp-read').tap()
  await $('.vp-rules p').waitFor()
  assert.equal(await $('.vp-error').isVisible(), false)
  await $('.vp-guide-error button').tap()
  await $('.chapters nav button').first().waitFor()
  assert.equal(await $('.vp-transcript p').count(), 3)
  assert.equal(await $('.chapters nav button').count(), 3)
  await press('Escape')
  outage = false
  await $('.vp-retry').tap()
  await steady()
  await page.waitForFunction(() => !document.querySelector('video').paused)
  assert.deepEqual(await video.evaluate((v) => [v.muted, v.playbackRate]), [true, 0.5])
  await close()
  console.log('Offline rules, metadata and film retry passed')

  await page.evaluate(() => {
    player.show(
      entries.find((g) => g.id === 'constellation'),
      { muted: true, clock: true },
    )
  })
  await steady()
  await video.evaluate((v) => v.pause())
  for (const [width, height] of [
    [280, 480],
    [320, 568],
    [375, 667],
    [390, 844],
    [480, 384],
    [568, 320],
    [844, 390],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    await $('.vp-badge').tap()
    await $('.vp-rates input[value="0.75"]').tap()
    assert.equal(await video.evaluate((v) => v.playbackRate), 0.75)
    if (height === 320 || width === 390) await shot('speed-' + width)
    const summary = $('.vp-transcript summary')
    await summary.tap()
    await $('.vp-transcript p').first().waitFor()
    const issues = await page.evaluate(() => {
      const get = (s) => document.querySelector(s)
      const box = (s) => get(s).getBoundingClientRect()
      const menu = get('.chapters')
      const issues = []
      if (menu.scrollWidth > menu.clientWidth + 1) issues.push('horizontal scroll')
      if (box('.chapters').top < Math.max(box('.filmhead p').bottom, box('.vp-close').bottom) - 1)
        issues.push('clock or close covered')
      if (box('.chapters').bottom > box('.vp-bar').top + 1) issues.push('bar covered')
      if (box('.vp-current-rate').bottom > box('.vp-bar').bottom) issues.push('speed clipped')
      if (box('.vp-slider input').width < 72) issues.push('short seek track')
      for (const input of menu.querySelectorAll('.vp-rates input')) {
        const r = input.getBoundingClientRect()
        if (r.height < 43 || r.width < 42) issues.push('small rate target')
      }
      return issues
    })
    assert.deepEqual(issues, [], width + '×' + height)
    await summary.tap()
    await $('.vp-return').tap()
    assert.equal(await $('.chapters').isVisible(), false)
    if (height === 320 || width === 390) await shot('bar-' + width)
  }
  await close()
  assert.deepEqual(errors, [])
  console.log('Compact controls and live turn clock passed eight layouts')
} finally {
  await browser.close()
}
