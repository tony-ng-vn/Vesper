// Exercise a direct share, a continuous scrub and native lazy image loading.
// No auth, user data or remote service are needed.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import { chromium } from 'playwright-core'

const server = express().use('/lessons', express.static('public/lessons')).listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    '--disable-gpu',
    '--disable-webgl',
    '--mute-audio',
    '--autoplay-policy=document-user-activation-required',
  ],
})
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  const covers = new Set(),
    clips = new Set(),
    errors = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.includes('/posters/')) covers.add(path)
    if (path.endsWith('.mp4')) clips.add(path)
  })
  await p.goto('http://127.0.0.1:' + server.address().port + '/lessons/#crown')
  const steady = () =>
    p.waitForFunction(() => {
      const v = document.querySelector('video')
      return v?.readyState >= 2 && !v.seeking
    })
  await p.waitForFunction(() => {
    const v = document.querySelector('video')
    return v?.readyState >= 2 && !v.seeking && v.paused && v.currentTime > 1
  })
  const count = await p.locator('#shelf button').count()
  assert.ok(count > 20)
  assert.equal(covers.size, 0, 'The hidden gallery must not compete with the requested film')
  assert.deepEqual([...clips], ['/lessons/crown.mp4'])
  const trial = await p.evaluate(async () => {
    const video = document.querySelector('video')
    const input = document.querySelector('.vp-slider input')
    const game = entries.find((g) => g.id === 'crown')
    video.pause()
    video.muted = true
    let seeks = 0
    video.addEventListener('seeking', () => seeks++)
    const target = game.times[2] + 0.4
    let follows = true
    for (let i = 1; i <= 24; i++) {
      const requested = (target * i) / 24
      input.value = requested
      input.dispatchEvent(new Event('input', { bubbles: true }))
      if (Math.abs(Number(input.value) - requested) > 0.001) follows = false
    }
    input.dispatchEvent(new Event('change', { bubbles: true }))
    const committed = video.currentTime
    // The artwork has not advanced inside the input task. While decoding,
    // the previous card layout and explanation must stay paired.
    const aligned = !video.seeking || document.querySelector('.vp-copy').textContent === game.parts[0]
    if (video.seeking) await new Promise((ok) => video.addEventListener('seeked', ok, { once: true }))
    return {
      target,
      committed,
      seeks,
      follows,
      aligned,
      caption: document.querySelector('.vp-copy').textContent,
      expected: game.parts[2],
      paused: video.paused,
      muted: video.muted,
    }
  })
  assert.ok(trial.follows)
  assert.ok(Math.abs(trial.target - trial.committed) < 0.01)
  assert.ok(trial.seeks <= 3, 'Do not queue a decode per input sample')
  assert.ok(trial.aligned, 'Keep the visible setup caption until the outcome frame arrives')
  assert.equal(trial.caption, trial.expected)
  assert.ok(trial.paused && trial.muted)
  await p.keyboard.press('Home')
  await steady()
  assert.equal(await p.locator('video').evaluate((v) => v.currentTime), 0)
  await p.keyboard.press('Escape')
  await p.locator('video').waitFor({ state: 'detached' })
  const firstReady = () =>
    p.waitForFunction(() => document.querySelector('#shelf img')?.naturalWidth > 0)
  await firstReady()
  assert.equal(await p.evaluate(() => document.activeElement.dataset.id), 'crown')
  assert.ok(covers.size > 0 && covers.size < count / 2)
  await p.reload()
  await firstReady()
  const search = p.getByRole('searchbox')
  await search.fill('River')
  await firstReady()
  await search.clear()
  await firstReady()
  await p.waitForLoadState('networkidle')
  assert.ok(covers.size < count / 2, 'Reload and clear search must leave distant posters deferred')
  const last = p.locator('#shelf button').last()
  await last.focus()
  await p.waitForFunction(() => document.activeElement.querySelector('img')?.naturalWidth > 0)
  assert.deepEqual([...clips], ['/lessons/crown.mp4'])
  assert.deepEqual(errors, [])
  console.log('Share, scrub, transcript timing, focus, reload and search passed')
} finally {
  await browser.close()
  server.close()
}
