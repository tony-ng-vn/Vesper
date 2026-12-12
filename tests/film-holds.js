// Prove that a scrub into a long held sample shows the same pixels as its
// opening, then crosses the chapter cut and seeks back to the right image.
// Run against a local house with GAME_URL=http://localhost:3000.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { catalog } from '../server/games.js'
import { timeline } from '../studio/timeline.js'
import { sequence } from '../studio/sequence.js'
import { FPS, track } from '../studio/track.js'

const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-gpu', '--disable-webgl', '--mute-audio'],
})
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
})
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
let checked = 0
try {
  await page.goto(base + '/lessons/index.html')
  for (const { id } of catalog()) {
    const { holds, ticks } = timeline(sequence(id), track(id).times)
    if (!holds) continue
    await page.locator('#shelf [data-id="' + id + '"]').click()
    await page.waitForFunction(() => document.querySelector('video')?.readyState > 1)
    const shots = await page.locator('video').evaluate(async (video, cut) => {
      video.pause()
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 144
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      const states = []
      for (const time of [0.15, cut / 2, cut - 0.04, cut + 0.04, cut / 2]) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Seek stalled at ' + time)), 10000)
          video.onseeked = () => {
            clearTimeout(timer)
            resolve()
          }
          video.currentTime = time
        })
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        states.push({
          image: canvas.toDataURL(),
          caption: document.querySelector('.vp-copy').textContent,
        })
      }
      return states.map((s) => ({
        same: s.image === states[0].image,
        setup: s.caption === states[0].caption,
      }))
    }, ticks[1] / FPS)
    assert.deepEqual(
      shots,
      [true, true, true, false, true].map((same) => ({ same, setup: same })),
      id + ' held image and caption',
    )
    checked++
    await page.locator('.vp-close').click()
    await page.locator('video').waitFor({ state: 'detached' })
  }
  assert.ok(checked)
  assert.deepEqual(errors, [])
  console.log(checked + ' held-board lessons passed five mobile seeks each')
} finally {
  await browser.close()
}
