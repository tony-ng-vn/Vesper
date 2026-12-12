import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { catalog } from '../server/games.js'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import express from 'express'
import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-gpu'],
})
const standalone = express()
  .use(express.static(resolve('public/lessons')))
  .listen(0, '127.0.0.1')
await once(standalone, 'listening')
const offline = 'http://127.0.0.1:' + standalone.address().port + '/index.html'
const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const file = pathToFileURL(resolve('public/lessons/index.html')).href
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
try {
  for (const url of [
    ...(process.env.CHECK_FILE ? [file] : []),
    offline,
    base + '/lessons/index.html',
  ]) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e))
    p.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    await p.goto(url + '#crown')
    await p.waitForSelector('.vp-ready')
    const ids = await p.locator('#shelf button').evaluateAll((a) => a.map((x) => x.dataset.id).sort())
    assert.deepEqual(
      ids,
      catalog()
        .map((g) => g.id)
        .sort(),
    )
    const video = p.locator('video')
    await p.waitForFunction(() => document.querySelector('video').readyState >= 2)
    if (await video.evaluate((v) => v.paused)) await p.click('.vp-panel')
    await p.waitForFunction(() => document.querySelector('video').currentTime > 0.1)
    await p.click('.vp-play')
    assert.ok(await video.evaluate((v) => v.paused))
    await p.click('.vp-sound')
    assert.equal(await video.evaluate((v) => v.muted), true)
    await p.keyboard.press('m')
    assert.equal(await video.evaluate((v) => v.muted), false)
    await p.locator('.vp-slider input').click({ position: { x: 120, y: 17 } })
    assert.ok(await video.evaluate((v) => v.currentTime > 1))
    await p.keyboard.press('ArrowRight')
    assert.ok(await video.evaluate((v) => v.currentTime > 6))
    await p.keyboard.press('c')
    await p.locator('.chapters details:first-of-type summary').click()
    assert.equal(await p.locator('.chapters details:first-of-type p:visible').count(), 3)
    await p.keyboard.press('Escape')
    await p.click('.vp-close')
    await video.waitFor({ state: 'detached' })
    if (shots && url !== file && url !== offline) {
      await p.waitForFunction(() => document.querySelector('#shelf img').naturalWidth > 0)
      await p.screenshot({ path: shots + '/library.png' })
    }
    await p.fill('input[type=search]', 'circuit')
    await p.locator('#shelf button').click()
    await p.waitForFunction(() => document.querySelector('video').currentTime > 0.2)
    assert.match(await p.innerText('.vp-badge'), /2 PLAYERS · CO-OP/i)
    await p.click('.vp-badge')
    await p.locator('.chapters nav button').last().click()
    await p.waitForFunction(() => document.querySelector('video').currentTime > 12)
    await video.evaluate((v) => {
      v.currentTime = v.duration - 0.2
    })
    await p.waitForFunction(() => document.querySelector('video').ended)
    await p.click('.vp-play')
    await p.waitForFunction(() => document.querySelector('video').currentTime < 1)
    await p.keyboard.press('Escape')
    await video.waitFor({ state: 'detached' })
    assert.deepEqual(errors, [])
    await p.close()
    console.log(
      'Library passed',
      url === file ? 'offline file' : url === offline ? 'standalone directory' : 'on server',
    )
  }
} finally {
  standalone.close()
  await browser.close()
}
