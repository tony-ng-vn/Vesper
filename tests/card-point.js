// Hover or tap a live-rendered card without dispatching the intercepted move.
// No helper or input suppression exists outside this disposable browser context.
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { start, view } from '../server/games.js'

const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: webkit.executablePath() })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox', '--disable-webgl', '--disable-gpu'],
    })
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000),
  dir = process.env.SHOTS
if (dir) mkdirSync(dir, { recursive: true })
const list = [],
  errors = []
let seed = 31756
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const details = (b) =>
  b.evaluate((el) => {
    const r = el.getBoundingClientRect(),
      s = getComputedStyle(el)
    return {
      hover: el.matches(':hover'),
      background: s.backgroundImage,
      transform: s.transform,
      shadow: s.boxShadow,
      x: r.x,
      y: r.y,
      w: r.width,
      h: r.height,
    }
  })
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1366, height: 768 },
      hasTouch: touch,
      isMobile: touch,
      reducedMotion: 'no-preference',
    })
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (id, ...args) {
        return id.startsWith('webgl') ? null : getContext.call(this, id, ...args)
      }
    })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/main.js', async (r) => {
      const response = await r.fetch()
      await r.fulfill({
        response,
        body:
          (await response.text()) +
          `
    window.putHand=m=>{data.match=m;matchView()}
    window.addEventListener('click',e=>{
      if(e.target.closest('.hand [data-do=act]')){e.stopImmediatePropagation();e.preventDefault()}
    },true)
   `,
      })
    })
    await page.goto(base)
    await page.waitForSelector('#loading[hidden]', { state: 'attached' })
    for (const id of ['crown', 'river', 'dice']) {
      const m = view(start(id, ['Rose', 'Amber']), 0)
      m.key = id + 'point'
      await page.evaluate((m) => putHand(m), m)
      await page.evaluate(() => document.fonts.ready)
      const first = page.locator('.hand [data-do=act]').first()
      await first.waitFor({ state: 'visible' })
      const shot = async (suffix) => {
        if (!dir) return
        const clip = await page.locator('.hand').boundingBox()
        const viewport = page.viewportSize()
        const x = Math.max(0, clip.x - 12),
          y = Math.max(0, clip.y - 24)
        await page.screenshot({
          path: dir + '/' + id + '-' + (touch ? 'touch' : 'hover') + '-' + suffix + '.jpg',
          quality: 95,
          clip: {
            x,
            y,
            width: Math.min(clip.width + 24, viewport.width - x),
            height: Math.min(clip.height + 44, viewport.height - y),
          },
        })
      }
      // WebKit can postpone a newly dealt hand's first paint. Wait for
      // finite transitions on that card and its ancestors before comparing
      // hit targets. The ambient light on the embers runs forever.
      const settle = () =>
        first.evaluate(async (el) => {
          await new Promise(requestAnimationFrame)
          // Some touch engines hold :active for one or two extra frames.
          for (let i = 0; i < 12 && el.matches(':active'); i++) await new Promise(requestAnimationFrame)
          for (let e = el; e; e = e.parentElement) {
            const changes = e
              .getAnimations()
              .filter((a) => Number.isFinite(a.effect?.getTiming().iterations))
            await Promise.all(changes.map((a) => a.finished.catch(() => {})))
          }
          await new Promise(requestAnimationFrame)
        })
      await settle()
      const rest = await details(first)
      await shot('rest')
      if (touch) await first.tap()
      else await first.hover()
      await settle()
      const point = await details(first)
      await shot('point')
      const rec = { id, touch, rest, point }
      if (!touch) {
        await page.mouse.move(1, 1)
        await settle()
        const x = rest.x + rest.w * 0.5,
          y = rest.y + rest.h - 4
        await page.mouse.move(x, y)
        await settle()
        rec.reachable = await first.evaluate(
          (el, { x, y }) => el.contains(document.elementFromPoint(x, y)),
          { x, y },
        )
        await page.mouse.move(1, 1)
      }
      list.push(rec)
    }
    await page.close()
  }
  if (dir) writeFileSync(dir + '/points.json', JSON.stringify(list, null, 2))
  for (const { id, touch, rest, point, reachable } of list)
    console.log(
      id,
      touch ? 'tap' : 'hover',
      'sticky',
      point.hover,
      'image',
      rest.background === point.background,
      'offset',
      Math.round(point.y - rest.y),
      'edge',
      reachable,
    )
  assert.deepEqual(errors, [])
  for (const { id, touch, rest, point, reachable } of list) {
    assert.notEqual(rest.background, 'none', id + ' is missing its surface')
    assert.equal(point.background, rest.background, id + ' lost its surface')
    if (touch)
      for (const prop of ['x', 'y', 'w', 'h'])
        assert.ok(Math.abs(point[prop] - rest[prop]) < 0.1, id + ' retained a hover offset on ' + prop)
    else assert.ok(reachable, id + ' lost the bottom of its hit target')
  }
} finally {
  await browser.close()
}
