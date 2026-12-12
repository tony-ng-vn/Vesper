import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
const dir = process.env.SHOTS
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(25000)
const issues = []
// This complete route has its own reveal analysis, including after reload.
const advice = []
page.on('request', (r) => {
  if (new URL(r.url()).pathname === '/coach.js') advice.push(r.url())
})
page.on('pageerror', (e) => {
  issues.push(e.message)
  console.log(e.message)
})
const click = (q) => page.locator(q).first().click()
const shot = async (file) => {
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.evaluate(async () => document.fonts.ready)
  await page.screenshot({ path: dir + '/' + file + '.jpg', quality: 94, animations: 'disabled' })
}
try {
  await page.goto(process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000))
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await click('#profile')
  const training = page.locator('[data-do=training]')
  if (await training.count()) {
    assert.equal(await training.getAttribute('aria-pressed'), 'false')
    await training.click()
    await page.waitForSelector('[data-do=training][aria-pressed=true]')
  }
  await click('.close')
  await click('#roomAccess [data-v=crown]')
  await page.waitForSelector('.players')
  await page.waitForSelector('#seatPlace:visible')
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({width, height:width===320?568:800})
    assert.match(await page.innerText('.seating .players'), /Chair [1-9]/)
    assert.equal(await page.locator('#toast.visible').count(), 0)
    const fits = await page.locator('.seating').evaluate((e) => {
      const close = e.querySelector('.close')
      const rect = close.getBoundingClientRect()
      return e.scrollWidth <= e.clientWidth + 1 &&
        close.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))
    })
    assert.ok(fits, 'unobstructed close at ' + width)
    await shot(width === 1280 ? 'entry' : 'entry-' + width)
  }
  await click('[data-v=practice]')
  await page.waitForSelector('.hand button')
  await shot('table')
  for (const n of [7, 2, 4, 1, 5, 3, 6]) {
    await click('.hand button[data-v="' + n + '"]')
    await page.waitForFunction((n) => !document.querySelector('.hand button[data-v="' + n + '"]'), n)
  }
  await page.waitForSelector('.royal-result')
  await shot('final')
  await click('[data-do=review]')
  await page.waitForSelector('.record-turn')
  await shot('review')
  const swap = page.locator('[data-do=swapRank][data-v="1"]')
  await swap.click()
  assert.match(await page.innerText('.record-comparison'), /Swap with round 4/)
  await shot('swap')
  await swap.click()
  assert.ok(await page.locator('.record-comparison').isHidden())
  assert.match(await page.innerText('.record-turn'), /You played 7/)
  await click('[data-do=reviewStep][data-v="1"]')
  assert.match(await page.innerText('.record-turn'), /You played 2/)
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('review-phone')
  await click('[data-do=reviewStep][data-v="-1"]')
  const track=page.getByRole('slider',{ name: 'Go to move' })
  await track.focus()
  await page.keyboard.press('End')
  assert.match(await page.innerText('.review-nav'), /Move 7 of 7/)
  assert.match(await page.innerText('.record-turn'), /You played 6/)
  await page.keyboard.press('Home')
  assert.match(await page.innerText('.record-turn'), /You played 7/)
  await page.locator('.review-nav [data-v="1"]').focus()
  await page.keyboard.press('ArrowRight')
  assert.match(await page.innerText('.record-turn'), /You played 2/)
  await page.keyboard.press('ArrowLeft')
  const download = page.waitForEvent('download')
  await click('[data-do=downloadReview]')
  const row = JSON.parse(readFileSync(await (await download).path()))
  assert.equal(row.game, 'crown')
  assert.equal(row.events.length, 7)
  assert.ok(
    row.events.every((e) => e.before.legal.includes(e.id) && e.seat === row.seat && e.after?.reveal),
  )
  assert.ok(!row.owners && !JSON.stringify(row).includes('Guest'))
  await click('.chronicle [data-do=interact]')
  await click('[data-do=dismiss]')
  await page.waitForSelector('#hud:visible')
  await page.reload()
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await click('#profile')
  if (await training.count()) assert.equal(await training.getAttribute('aria-pressed'), 'true')
  await click('[data-do=recordsPage]')
  await page.waitForSelector('.record-link')
  await shot('history')
  await click('.record-link')
  await page.waitForSelector('.record-turn')
  assert.match(await page.innerText('.record-turn'), /You played 7/)
  assert.deepEqual(issues, [])
  assert.deepEqual(advice, [])
  assert.ok((await page.innerText('.record-turn .lesson-tip')).length > 0)
  console.log('Passed', row.events.length, 'moves, reveal, analysis, JSON, reload, history')
} finally {
  if (issues.length) console.error(issues)
  await browser.close()
}
