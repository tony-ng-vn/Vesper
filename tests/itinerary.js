// One profile follows all three journeys without replacing the navigation
// functions, touching a save file or inspecting hidden game state.
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { journeys } from '../public/folio.js'
import { residents } from '../public/plan.js'
const dir = process.env.SHOTS || 'captures/itinerary'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
p.setDefaultTimeout(25000)
const errors = [],
  report = []
p.on('pageerror', (e) => errors.push(e.message))
const click = (q) => p.locator(q).first().click()
const ready = () => p.waitForSelector('#loading[hidden]', { state: 'attached' })
const shot = async (name) => {
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: dir + '/' + name + '.jpg', quality: 95, animations: 'disabled' })
}
const go = async () => {
  await p.keyboard.press('j')
  await click('[data-collection=visits]')
}
try {
  await p.goto('http://localhost:' + (process.env.PORT || 3000))
  await ready()
  await click('#tools [data-do=settings]')
  await p.selectOption('#travel', 'direct')
  await click('.close')
  for (let k = 0; k < residents.length; k++) {
    await p.keyboard.press('p')
    await click('[data-do=cast]')
    if (k === 0) {
      await p.waitForFunction(
        () =>
          [...document.querySelectorAll('.cameo img')].filter((el) => el.naturalWidth === 384)
            .length === 12,
      )
      await shot('residents')
    }
    if (k === 5) await p.setViewportSize({ width: 390, height: 844 })
    const npc = residents[k]
    await click('[data-do=findResident][data-v="' + npc.id + '"]')
    await p.waitForSelector('.conversation')
    assert.equal(await p.innerText('.conversation h2'), npc.name)
    if (k === 0 || k === 5) await shot('talk' + k)
    await click('[data-do=partner]')
    await p.waitForSelector('#hud:visible')
    await p.waitForTimeout(260)
    await p.keyboard.press('p')
    await click('[data-do=cast]')
    await p.waitForSelector('[data-v="' + npc.id + '"].partner')
    await click('.close')
  }
  console.log('Every resident approached and chose to partner')
  for (const [season, { ids }] of journeys.entries()) {
    for (const id of ids) {
      await go()
      const row = p.locator('details:has([data-do=sit][data-v="' + id + '"])').first()
      if (!(await row.evaluate((e) => e.open))) await row.locator('summary').click()
      await click('.trip [data-do=sit][data-v="' + id + '"]')
      await p.waitForSelector('[data-v=practice] .cameo')
      if (id === 'crown' || id === 'bells') await shot('partner-' + id)
      await click('[data-v=practice]')
      let played = []
      for (;;) {
        await p.waitForSelector('[data-do=act]:enabled:visible,[data-do=review]:visible')
        if (await p.locator('[data-do=review]:visible').count()) break
        const moves = p.locator('[data-do=act]:enabled:visible')
        const i = Math.floor((await moves.count()) * 0.413)
        const choice = moves.nth(i)
        const table = await p.locator('.tabletop').first().elementHandle()
        played.push(await choice.getAttribute('data-v'))
        await choice.click()
        await p.waitForFunction((el) => !el.isConnected, table)
        await table.dispose()
        assert.ok(played.length < 110)
      }
      await click('[data-do=review]')
      await p.waitForSelector('.record-turn')
      const waiting = p.waitForEvent('download')
      await click('[data-do=downloadReview]')
      const record = JSON.parse(readFileSync(await (await waiting).path()))
      assert.equal(record.game, id)
      assert.equal(record.reason, 'completed')
      assert.deepEqual(
        record.events.filter((e) => e.type === 'move').map((e) => e.id),
        played,
      )
      await click('.chronicle [data-do=interact]')
      await click('[data-do=dismiss]')
      await p.waitForSelector('#hud:visible')
      report.push({ id, moves: played.length, score: record.score })
      console.log(id, played.length, 'decisions')
    }
    await p.reload()
    await ready()
    await go()
    assert.equal(await p.locator('.trip.complete').count(), season + 1)
    await shot('seal-' + (season + 1))
    await click('.close')
  }
  await go()
  await click('[data-collection=record]')
  await p.waitForSelector('.stats')
  assert.equal(await p.locator('.record-line b').first().textContent(), '9')
  assert.equal(await p.locator('.stamps>.complete').count(), 3)
  await shot('results-phone')
  await p.setViewportSize({ width: 1366, height: 920 })
  await shot('results')
  assert.deepEqual(errors, [])
  console.log(
    'Passed all 12 approaches, nine full games, each reviewed and downloaded, three matching seals after reload.',
  )
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-420), errors)
  await shot('debug')
  throw e
} finally {
  writeFileSync(dir + '/report.json', JSON.stringify({ report, errors }, null, 2))
  await browser.close()
}
