// Exercise the production two-pass renderer, context recovery and reflow.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const dir = process.env.SHOTS || 'captures/stability'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const issues = []
async function open(disable = false) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(65000)
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('net::ERR_FAILED')) issues.push(m.text().slice(-600))
  })
  await p.addInitScript((disable) => {
    localStorage.vesperPrefs = '{corrupted'
    if (disable) {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...options) {
        return type.startsWith('webgl') ? null : get.call(this, type, ...options)
      }
    }
  }, disable)
  let kitRequests = 0
  await p.route('**/materials/atelier.bin', (r) => (++kitRequests === 1 ? r.abort() : r.continue()))
  await p.route('**/world.js', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      body:
        (await response.text()).replace(
          'function photograph(enabled) {',
          'function photograph(enabled) { window.captures=(window.captures||0)+1;',
        ) +
        '\nwindow.renderStats=()=>({width:renderer.domElement.width,height:renderer.domElement.height,captures:window.captures,draws:renderer.info.render.calls,moving:inMotion})',
    })
  })
  await p.goto(base)
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  if (disable) assert.equal(kitRequests, 0, 'the room path must never request the kit')
  else assert.ok(kitRequests >= 2)
  return p
}
const shot = (p, id) =>
  p.screenshot({ path: dir + '/' + id + '.jpg', quality: 94, animations: 'disabled' })
const report = {}
try {
  const p = await open()
  await p.waitForTimeout(470)
  const samples = await p.evaluate(async () => {
    const w = await import('/world.js')
    const frames = async (n = 2) => {
      for (let j = 0; j < n; j++) await new Promise(requestAnimationFrame)
    }
    await frames(6)
    const records = [renderStats()]
    for (let k = 0; k < 5; k++) {
      w.people([{ id: 'walk', color: 1, x: -1.65 - k * 0.2, z: 3.1, yaw: 0.24 * k }])
      await frames()
      records.push(renderStats())
    }
    w.people([])
    await frames()
    records.push(renderStats())
    return records
  })
  console.log('Peer movement', samples)
  assert.ok(
    samples.every(
      (x) => x.width === 1280 && x.height === 800 && !x.moving && x.captures === samples[0].captures,
    ),
  )
  assert.ok(samples.some((x) => x.draws < 15))
  report.peers = samples
  await p.evaluate(() => {
    window.loss = document
      .querySelector('canvas')
      .getContext('webgl2')
      .getExtension('WEBGL_lose_context')
    window.loss.loseContext()
  })
  await p.waitForSelector('#roomAccess button[data-v=crown]')
  await p.waitForTimeout(210)
  await p.evaluate(() => window.loss.restoreContext())
  await p.waitForSelector('#focus .key')
  await p.waitForFunction((n) => renderStats().captures > n, samples[0].captures)
  await shot(p, 'restored')
  await p.keyboard.press('e')
  await p.waitForSelector('.seating')
  await p.waitForFunction(() => document.querySelector('.displayCase img')?.naturalWidth > 0)
  await shot(p, 'seat')
  await p.click('[data-v=practice]')
  await p.waitForSelector('.hand .card')
  report.sizes = []
  for (const [width, height] of [
    [1280, 800],
    [1024, 768],
    [768, 1024],
    [844, 390],
    [667, 375],
    [568, 320],
    [521, 752],
    [430, 932],
    [390, 844],
    [360, 740],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const detail = await p.evaluate(() => {
      let cards = Array.from(document.querySelectorAll('.hand button.card'))
      const rc = cards.map((c) => c.getBoundingClientRect())
      const outer = document.querySelector('.tabletop')
      const violations = rc.filter(
        (r, j) =>
          r.left < 0 ||
          r.top < 0 ||
          r.right > innerWidth ||
          r.bottom > innerHeight ||
          (j && rc[j - 1].right > r.left + 1),
      )
      const missed = cards.filter((c, j) => {
        const r = rc[j]
        return !c.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      })
      return {
        width: innerWidth,
        height: innerHeight,
        cards: cards.length,
        violations: violations.length,
        missed: missed.length,
        overflow: outer.scrollWidth - outer.clientWidth,
        vertical: outer.scrollHeight - outer.clientHeight,
      }
    })
    report.sizes.push(detail)
    console.log(JSON.stringify(detail))
    if ([1280, 844, 568, 390, 320].includes(width)) await shot(p, 'hand-' + width)
  }
  await p.close()
  const q = await open(true)
  await q.setViewportSize({ width: 390, height: 844 })
  await q.waitForSelector('#roomAccess button[data-v=crown]')
  await shot(q, 'room-view')
  await q.click('#roomAccess [data-v=crown]')
  await q.waitForSelector('.players')
  await q.click('[data-v=practice]')
  for (let j = 0; j < 7; j++) await q.locator('.hand button.card').first().click()
  await q.click('[data-do=dismiss]')
  await q.click('#roomAccess [data-do=book]')
  await q.fill('#filter', 'Knight')
  await q.click('summary')
  await q.click('.journal [data-do=sit][data-v=tour]')
  await q.waitForSelector('.seating')
  assert.match(await q.innerText('.seating'), /Knight/i)
  report.noWebGL = 'Match completed and route to Library verified'
  console.log(report.noWebGL)
  assert.equal(
    report.sizes.every((x) => x.cards === 7 && !x.violations && !x.missed && x.overflow === 0),
    true,
  )
  assert.deepEqual(issues, [])
} finally {
  console.log('Issues', issues)
  writeFileSync(dir + '/stability.json', JSON.stringify({ report, issues }, null, 2))
  await browser.close()
}
