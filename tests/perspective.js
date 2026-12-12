// Play the seated camera from normal user controls. Keep the same hand,
// timer and public result when switching to the overhead presentation.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = process.env.SHOTS || 'captures/perspective'
mkdirSync(dir, { recursive: true })
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const p = await b.newPage({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' })
p.setDefaultTimeout(75000)
const issues = [],
  captures = []
p.on('pageerror', (e) => {
  console.log(e.message)
  issues.push(e.message)
})
p.on('console', (m) => {
  if (m.type() === 'error') issues.push(m.text().slice(-250))
})
const act = async (id) =>
  p
    .locator('[data-do="' + id + '"]:visible')
    .first()
    .click()
async function shot(id) {
  await p.evaluate(async () => {
    await document.fonts.ready
    for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame)
  })
  const bounds = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.royal-bar button,.royal-caption,.royal-condition,.royal-prompt,.royal-path,.hand button,.royal-recap',
      ),
    ]
      .filter((el) => el.getClientRects().length)
      .map((e) => {
        const r = e.getBoundingClientRect()
        return {
          name: e.getAttribute('data-do') || e.className,
          x: r.x,
          y: r.y,
          w: r.width,
          h: r.height,
        }
      }),
  )
  const size = p.viewportSize()
  const problems = []
  for (const [k, r] of bounds.entries()) {
    if (r.x < -3 || r.y < -4 || r.x + r.w > size.width + 3 || r.y + r.h > size.height + 6)
      problems.push(r.name + ' overflows')
    for (const s of bounds.slice(0, k)) {
      if (s.name === 'act' && r.name === 'act') continue
      if (
        Math.min(s.x + s.w, r.x + r.w) - Math.max(s.x, r.x) > 2 &&
        Math.min(s.y + s.h, r.y + r.h) - Math.max(s.y, r.y) > 2
      )
        problems.push(r.name + ' overlaps ' + s.name)
    }
  }
  captures.push({ id, size, bounds, problems })
  await p.screenshot({ path: dir + '/' + id + '.jpg', quality: 96, animations: 'disabled' })
  console.log(id, problems)
}
try {
  await p.goto(process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await p.click('#tools [data-do=settings]')
  await p.selectOption('#travel', 'direct')
  await p.click('.close')
  await p.click('#markers [data-v=crown]')
  await p.waitForSelector('.players')
  await p.click('[data-v=practice]')
  await p.waitForSelector('.hand button')
  await p.waitForSelector('[data-do=perspective]')
  await shot('above')
  await act('perspective')
  await p.waitForSelector('.from-chair')
  await shot('first')
  await p.click('.hand button[data-v="7"]')
  await p.waitForSelector('.royal-recap')
  await shot('after')
  for (const [w, h] of [
    [390, 844],
    [320, 568],
    [568, 320],
    [844, 390],
    [768, 1024],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    await shot('chair-' + w)
  }
  console.log('opening rules')
  await act('rules')
  await p.waitForSelector('.royal-rules')
  await p.click('.royal-rules [data-do=rules]')
  await p.waitForSelector('.from-chair')
  console.log('switch layout')
  await act('perspective')
  assert.equal(await p.locator('.hand button').count(), 6)
  await act('perspective')
  await p.waitForSelector('.from-chair')
  if (process.env.RESET) {
    console.log('reset graphics')
    await p.evaluate(() => {
      window.loss = document
        .querySelector('#view')
        .getContext('webgl2')
        .getExtension('WEBGL_lose_context')
      window.loss.loseContext()
    })
    await p.waitForSelector('body.still', { state: 'attached' })
    await p.waitForSelector('.from-chair', { state: 'detached' })
    await shot('lost')
    assert.equal(await p.locator('.hand button').count(), 6)
    await p.evaluate(() => window.loss.restoreContext())
    await p.waitForSelector('.from-chair')
    await shot('restored')
  }
  for (const n of [2, 4, 1, 5, 3, 6]) {
    await p.click('.hand button[data-v="' + n + '"]')
    await p.waitForFunction((n) => !document.querySelector('.hand button[data-v="' + n + '"]'), n)
  }
  await p.waitForSelector('.royal-result')
  await shot('result')
  await act('review')
  await p.waitForSelector('.record-turn')
  await shot('private')
  assert.deepEqual(issues, [])
  assert.deepEqual(
    captures.flatMap((c) => c.problems),
    [],
  )
} finally {
  writeFileSync(dir + '/report.json', JSON.stringify({ captures, issues }, null, 2))
  await b.close()
}
