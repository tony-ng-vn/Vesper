// Verify real keyboard traversal and the visible target, including
// the outline, after the browser scrolls a short Settings panel.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl', '--mute-audio'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    isMobile: true,
    hasTouch: true,
  })
  await page.goto(base)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.locator('#tools [data-do=settings]').first().tap()
  const area = page.locator('#modal .panel')
  const mute = area.locator('[data-do=sound]')
  const keys = ['sound', 'clean', 'spawn', 'profile']
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height })
    await area.locator('[data-mix=music]').focus()
    const checks = []
    for (const key of keys) {
      await page.keyboard.press('Tab')
      const state = await area.evaluate((panel) => {
        const el = document.activeElement
        const box = el.getBoundingClientRect()
        const parent = panel.getBoundingClientRect()
        const style = getComputedStyle(el)
        const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
        const view = window.visualViewport
        return {
          key: el.dataset.do,
          w: Math.round(box.width),
          h: Math.round(box.height),
          visible:
            el.matches(':focus-visible') &&
            ring > 0 &&
            box.left - ring >= Math.max(parent.left, view.offsetLeft) &&
            box.right + ring <= Math.min(parent.right, view.offsetLeft + view.width) &&
            box.top - ring >= Math.max(parent.top, view.offsetTop) &&
            box.bottom + ring <= Math.min(parent.bottom, view.offsetTop + view.height),
          fits: el.scrollWidth <= el.clientWidth + 1 && panel.scrollWidth <= panel.clientWidth + 1,
        }
      })
      checks.push(state)
      assert.equal(state.key, key)
      assert.ok(
        state.visible && state.fits && state.w >= 44 && state.h >= 44 && state.h <= 56,
        width + '×' + height + ' ' + JSON.stringify(state),
      )
    }
    console.log(width + '×' + height, checks.map((s) => s.key + ' ' + s.w + '×' + s.h).join(', '))
    if (process.env.SETTINGS_PNG)
      await page.screenshot({ path: process.env.SETTINGS_PNG + '/settings-' + width + '.png' })
    for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+Tab')
    const top = await area.evaluate((el) => el.scrollTop)
    for (const label of ['Unmute sound', 'Mute sound']) {
      await page.keyboard.press('Enter')
      assert.equal(await mute.textContent(), label)
      assert.equal(await mute.evaluate((el) => document.activeElement === el), true)
      assert.ok(Math.abs((await area.evaluate((el) => el.scrollTop)) - top) <= 1)
    }
  }
} finally {
  await browser.close()
}
