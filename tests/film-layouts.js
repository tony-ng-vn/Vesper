// Exhaust each shot's longest inputs with real fonts, then exercise timing by
// seeking real media in the reusable player for each game.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-gpu'],
})
const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const p = await browser.newPage({ viewport: { width: 1896, height: 1312 } })
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const shots = process.env.SHOTS
if (shots) fs.mkdirSync(shots, { recursive: true })
const sizes = [
  [1896, 1312],
  [1366, 768],
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [568, 320],
  [667, 375],
  [844, 390],
  [915, 412],
  [600, 520],
]
try {
  await p.goto(base + '/lessons/index.html#crown')
  await p.waitForFunction(() => document.querySelector('video')?.readyState > 1)
  const all = await p.evaluate(async () => {
    const video = document.querySelector('video')
    video.pause()
    await document.fonts.ready
    return entries
  })
  const snapshot = async (name) => {
    if (shots) await p.screenshot({ path: shots + '/' + name + '.png' })
  }
  const breaks = []
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    const bad = await p.evaluate(async (list) => {
      const get = (s) => document.querySelector(s),
        box = (el) => el.getBoundingClientRect()
      const panel = get('.vp-panel'),
        badge = get('.vp-badge'),
        title = get('.vp-name'),
        copy = get('.vp-copy'),
        summary = get('.vp-summary'),
        close = get('.vp-close'),
        bar = get('.vp-bar')
      const issues = []
      const inside = (r, p) =>
        r.x >= p.x - 1 && r.bottom <= p.bottom + 1 && r.top >= p.top - 1 && r.right <= p.right + 1
      const frame = box(get('.film'))
      for (const el of [badge, close, bar, panel])
        if (!inside(box(el), frame)) issues.push(el.className)
      if (box(panel).top < box(badge).bottom || box(bar).top < box(panel).bottom)
        issues.push('vertical gap')
      if (getComputedStyle(title).display === 'none') return issues
      await document.fonts.load(getComputedStyle(title).font || '700 30px VesperSerif')
      await document.fonts.load(getComputedStyle(copy).font || '400 18px VesperSerif')
      for (const game of list) {
        title.textContent = badge.firstElementChild.textContent = game.name
        badge.lastElementChild.textContent = game.seats
        for (const [i, text] of game.parts.entries()) {
          copy.textContent = text
          summary.textContent = game.summaries[i]
          panel.style.setProperty('--zoom', 1516 / game.framing[i])
          const panelRect = box(panel)
          for (const el of [title, copy, summary]) {
            if (!inside(box(el), panelRect) || el.scrollWidth > el.clientWidth + 1)
              issues.push(game.id + i + ' ' + el.className)
          }
          if (
            box(badge).right > box(close).left ||
            badge.scrollWidth > badge.clientWidth + 1 ||
            badge.scrollHeight > badge.clientHeight + 1
          )
            issues.push(game.id + i + ' badge')
          const visual = box(get('.vp-visual')),
            crop = box(get('.vp-crop'))
          if (crop.height > visual.height + 2)
            issues.push(game.id + i + ' clipped ' + Math.round(crop.height - visual.height))
          if (visual.top < box(title).bottom - 1 || box(copy).top < box(summary).bottom - 1)
            issues.push(game.id + i + ' overlap')
        }
      }
      return issues
    }, all)
    if (bad.length) breaks.push({ width, height, count: bad.length, sample: bad.slice(0, 8) })
  }
  console.log('Responsive checks', sizes.length * 3 * all.length, 'shots', JSON.stringify(breaks))
  await p.click('.vp-close')
  await p.locator('video').waitFor({ state: 'detached' })
  if (!process.env.LAYOUT_ONLY) {
    for (const game of all) {
      await p.setViewportSize(
        game.id === 'crown' ? { width: 1896, height: 1312 } : { width: 390, height: 844 },
      )
      await p.locator('#shelf [data-id="' + game.id + '"]').click()
      const v = p.locator('video')
      await p.waitForFunction(() => document.querySelector('video')?.readyState > 1)
      assert.equal(await v.evaluate((el) => el.videoWidth), 1516)
      for (const [i, t] of game.times.entries()) {
        await v.evaluate(
          async (el, t) => {
            el.pause()
            await new Promise((done) => {
              el.onseeked = done
              el.currentTime = t
            })
          },
          game.id === 'crown' && i === 2 ? 17 : t + 1.8,
        )
        await p.waitForFunction(
          (s) => document.querySelector('.vp-copy')?.textContent === s,
          game.parts[i],
          { timeout: 3500 },
        )
        if (i === 2 && game.id === 'crown') {
          await v.evaluate(async (el) => {
            el.playbackRate = 0.125
            await el.play()
          })
          await p.waitForFunction(() => document.querySelector('.vp-time span').textContent === '0:17')
          await snapshot('crown')
          await p.setViewportSize({ width: 390, height: 844 })
          await snapshot('phone')
          await p.setViewportSize({ width: 844, height: 390 })
          await snapshot('landscape')
        } else if (
          i === 1 &&
          ['five', 'flags', 'constellation', 'word', 'relay', 'tour', 'claim'].includes(game.id)
        )
          await snapshot(game.id)
      }
      await p.keyboard.press('Escape')
      await v.waitFor({ state: 'detached' })
    }
    console.log(all.length + ' films opened, every chapter seeked, captions matched')
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(breaks, [])
} finally {
  await browser.close()
}
