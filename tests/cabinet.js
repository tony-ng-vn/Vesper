// Use the actual room fallback and application modules on a disposable server.
// Test helpers place the standing eye only. Use real E, buttons and routes.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { cases } from '../public/cases.js'
import { room } from '../public/plan.js'
import { catalog } from '../server/games.js'

const url = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl', '--disable-gpu'],
})
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  reducedMotion: 'reduce',
})
p.setDefaultTimeout(20000)
const dir = process.env.SHOTS
if (dir) mkdirSync(dir, { recursive: true })
const shot = async (name) => {
  if (dir) await p.screenshot({ path: dir + '/' + name + '.jpg', quality: 94 })
}
const errors = [],
  clips = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('request', (r) => {
  if (r.url().includes('.mp4')) clips.push(r.url())
})
const prompt = '#roomAccess [data-do=object][data-v=arena]'
const point = (caseId, away = false) =>
  p.evaluate(
    async ([caseId, away]) => {
      const { placeMe } = await import('/navigation.js')
      const { cases } = await import('/cases.js')
      const c = cases.find((c) => c.id === caseId)
      const side = Math.abs(c.x) > Math.abs(c.z)
      const x = c.x - (side ? Math.sign(c.x) * 1.35 : 0),
        z = c.z - (side ? 0 : Math.sign(c.z) * 1.35)
      placeMe(x, z, Math.atan2(x - c.x, z - c.z) + (away ? Math.PI : 0))
    },
    [caseId, away],
  )
const tap = (sel) => p.locator(sel).first().tap()
try {
  await p.goto(url)
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  assert.equal(await p.locator(prompt).count(), 0)
  await p.click('#tools [data-do=settings]')
  await p.selectOption('#travel', 'direct')
  await p.click('.close')
  // Failed optional duration metadata must leave ordinary controls usable.
  await p.route('**/lessons/chapters.json', (route) => route.abort(), { times: 1 })
  const missing = p.waitForEvent('requestfailed', (r) => r.url().endsWith('/lessons/chapters.json'))
  await point('case-library-2')
  await tap(prompt)
  await missing
  await p.waitForSelector('.cabinet [data-do=watch]')
  await tap('.cabinet [data-do=book]')
  await p.waitForSelector('.folio #filter')
  await p.keyboard.press('Escape')
  const visited = new Set()
  for (const c of cases) {
    await point(c.id)
    await p.waitForSelector(prompt)
    assert.equal((await p.innerText(prompt)).trim(), c.action)
    if (!visited.has(c.target)) {
      visited.add(c.target)
      await p.keyboard.press('e')
      await p.waitForSelector('.cabinet')
      const ids = room(c.target).games
      const rows = await p.locator('.cabinet details').evaluateAll((els) =>
        els.map((d) => ({
          id: d.querySelector('[data-do=sit]').dataset.v,
          name: d.querySelector('summary b').textContent,
          seats: d.querySelector('summary span').textContent,
          time: d.querySelector('small').textContent,
          watch: d.querySelector('[data-do=watch]').dataset.v,
          rules: d.querySelector('p').textContent,
        })),
      )
      assert.deepEqual(
        rows.map((r) => r.id),
        ids,
      )
      for (const row of rows) {
        const game = catalog().find((g) => g.id === row.id)
        assert.equal(row.name, game.name)
        assert.equal(row.rules, game.rules)
        assert.equal(row.watch, game.id)
        assert.equal(row.seats, game.solo ? '1 player' : '2 players')
        assert.match(row.time, game.solo ? /Untimed/ : /90 s/)
      }
      await p.waitForFunction(() =>
        [...document.querySelectorAll('.cabinet [data-do=watch]')].every((b) =>
          /0:\d\d/.test(b.textContent),
        ),
      )
      await shot(c.target)
      await p.keyboard.press('Escape')
    }
    await point(c.id, true)
    await p.waitForSelector(prompt, { state: 'detached' })
  }
  assert.equal(visited.size, 4)
  assert.equal(clips.length, 0)
  await point('case-cards-2')
  for (const [width, height] of [
    [1366, 768],
    [320, 480],
    [568, 320],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await tap(prompt)
    await p.waitForSelector('.cabinet')
    assert.deepEqual(
      await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.cabinet,.cabinet .journal,.cabinet summary,.cabinet .editions,.cabinet .entry,.cabinet button',
          ),
        ]
          .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className),
      ),
      [],
    )
    assert.match(await p.innerText('.cabinet .room-tab small'), /Season 1/i)
    await shot('salon-' + width)
    if (height < 550) {
      assert.equal(await p.locator('.cabinet details[open]').count(), 0)
      await tap('.cabinet summary')
      await p.waitForSelector('.cabinet [data-do=watch]')
    }
    if (width !== 390) await p.keyboard.press('Escape')
  }
  await tap('.cabinet details:has([data-v=draw]) summary')
  await tap('.cabinet [data-do=watch][data-v=draw]')
  await p.waitForFunction(() => {
    const v = document.querySelector('dialog[open] video')
    return v?.readyState >= 2 && v.currentSrc.includes('/draw.mp4')
  })
  await p.keyboard.press('Escape')
  await tap('.cabinet [data-do=sit][data-v=draw]')
  await p.waitForSelector('.seating [data-v=practice]')
  assert.equal(
    await p.evaluate(async () => {
      const { me } = await import('/navigation.js')
      const { roomAt } = await import('/plan.js')
      return roomAt(me.x, me.z).id
    }),
    'cards',
  )
  await shot('arrival')
  await tap('[data-v=practice]')
  await p.waitForSelector('.tabletop[data-game=draw]')
  assert.deepEqual(errors, [])
  console.log('Passed 16 sight lines, 14 listings, film return and a working Card Salon table.')
} catch (e) {
  await shot('failed')
  console.error(errors)
  throw e
} finally {
  await browser.close()
}
