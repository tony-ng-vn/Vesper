// A short landscape screen used to put both edges of the Room list under
// the HUD. Keep the real fallback controls usable even without WebGL.
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'
import { withHouse, chrome } from '../bench/local.mjs'

const browser = await chromium.launch({ executablePath: chrome, args: ['--disable-webgl'] })
try {
  await withHouse(async (conn) => {
    const page = await browser.newPage({
      viewport: { width: 720, height: 480 },
      reducedMotion: 'reduce',
    })
    await page.addInitScript(() => {
      localStorage.vesperPrefs = JSON.stringify({ travel: 'direct' })
    })
    await page.goto(conn.url)
    await page.waitForSelector('#loading[hidden]', { state: 'attached' })
    await page.keyboard.press('m')
    await page.click('.floor [data-v=cards]')
    await page.waitForSelector('#roomAccess [data-v=river]')
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of [
      [720, 480],
      [640, 360],
      [844, 390],
      [530, 550],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height })
      const state = await page.evaluate(() => {
        const box = (name) => document.querySelector(name).getBoundingClientRect()
        const list = document.querySelector('#roomAccess')
        return {
          top: box('#roomAccess').top - box('#hud header').bottom,
          bottom: box('#hud footer').top - box('#roomAccess').bottom,
          horizontal: list.scrollWidth - list.clientWidth,
          vertical: list.scrollHeight - list.clientHeight,
        }
      })
      console.log(width, height, state)
      assert.ok(state.top >= 0 && state.bottom >= 0, 'the tray must clear both HUD rows')
      assert.equal(state.horizontal, 0)
      if (height >= 480) assert.equal(state.vertical, 0)
      if (process.env.SHOTS)
        await page.screenshot({ path: process.env.SHOTS + '/tray-' + width + '.png' })
    }
    await page.setViewportSize({ width: 720, height: 480 })
    await page.click('#roomAccess [data-do=book]')
    await page.waitForSelector('#filter')
    await page.keyboard.press('Escape')
    await page.click('#roomAccess [data-v=river]')
    await page.waitForSelector('#seatPlace')
  })
} finally {
  await browser.close()
}
