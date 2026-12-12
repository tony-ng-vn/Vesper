// Two independent disposable guests. Real private invitation, reload, buttons,
// server validation, cancellation and consent. Use only a local test server.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const dir = process.env.SHOTS
if (dir) mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
const errors = []
const start = async (mobile) => {
  const p = await browser.newPage({
    viewport: mobile ? { width: 375, height: 667 } : { width: 1366, height: 768 },
    reducedMotion: 'reduce',
    hasTouch: mobile,
  })
  p.setDefaultTimeout(27000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(base)
  await ready(p)
  return p
}
const ready = (p) => p.waitForSelector('#loading[hidden]', { state: 'attached' })
const shoot = async (p, name) => {
  if (dir) await p.screenshot({ path: dir + '/' + name + '.jpg', quality: 95, animations: 'disabled' })
}
const button = (p, label) => p.getByRole('button', { name: label, exact: true })
const act = (p, verb) =>
  p
    .locator('[data-do="' + verb + '"]')
    .first()
    .click()
const seat = async (a, b, id) => {
  await a.click('#roomAccess [data-v="' + id + '"]')
  await a.click('[data-v="private"]')
  const code = await a.innerText('.code')
  await b.goto(base + '/#join=' + code)
  await act(b, 'acceptLink')
  for (const p of [a, b]) await p.waitForSelector('.tabletop[data-game="' + id + '"]')
}
const resume = async (p) => {
  await p.reload()
  await ready(p)
  if (!(await p.locator('.tabletop').count())) await p.click('#roomAccess [data-do=interact]')
  await p.waitForSelector('.tabletop')
}
const concede = async (p) => {
  await act(p, 'confirmResign')
  await act(p, 'resign')
}
const finish = async (a, b) => {
  await act(a, 'dismiss')
  await act(b, 'dismiss')
  for (const p of [a, b]) await p.waitForSelector('#roomAccess [data-v="orbit"]')
}
const rematch = async (a, b, id) => {
  const name = (p) => p.locator('[data-do=review]').first().getAttribute('data-v')
  await button(a, 'Rematch').waitFor()
  await button(b, 'Rematch').waitFor()
  const previous = await name(a)
  assert.ok(previous)
  assert.equal(await name(b), previous)
  await act(a, 'rematch')
  await button(a, 'Cancel request').waitFor()
  await button(b, 'Accept rematch').waitFor()
  await shoot(b, id + '-request')
  await act(a, 'rematch')
  await button(a, 'Rematch').waitFor()
  await button(b, 'Rematch').waitFor()
  await act(b, 'rematch')
  await button(b, 'Cancel request').waitFor()
  await button(a, 'Accept rematch').waitFor()
  await act(a, 'rematch')
  for (const p of [a, b]) {
    await p.waitForSelector('.tabletop[data-game="' + id + '"]:not([data-phase="result"])')
    assert.equal(await p.locator('[data-do="rematch"]').count(), 0)
  }
  await shoot(a, id + '-redeal')
  if (id === 'crown') {
    assert.equal(await a.locator('.hand .ivory.onyx').count(), 7)
    assert.equal(await b.locator('.hand .ivory.ruby').count(), 7)
  } else if (id === 'orbit') {
    await b.setViewportSize({ width: 568, height: 320 })
    await b.waitForSelector('.cell[data-do="act"]')
    assert.equal(await a.locator('.cell[data-do="act"]').count(), 0)
    await shoot(b, 'orbit-side')
    await b.locator('.cell[data-do="act"]').first().tap()
    await a.waitForSelector('.cell[data-do="act"]')
  }
  await concede(a)
  await button(b, 'Rematch').waitFor()
  assert.notEqual(await name(b), previous)
  await finish(a, b)
}
let a, b
try {
  a = await start(false)
  b = await start(true)
  await seat(a, b, 'crown')
  const card = (p, n) => p.locator('.hand [data-do="act"][data-v="' + n + '"]')
  await card(a, 1).focus()
  await a.keyboard.press('ArrowRight')
  assert.ok(await card(a, 2).evaluate((el) => document.activeElement === el))
  await a.keyboard.press('ArrowLeft')
  await a.keyboard.press('Enter')
  await a.waitForSelector('.ivory.sealed')
  assert.equal(await b.locator('.ivory.sealed').count(), 0)
  assert.equal(await b.locator('.hand [data-do="act"]').count(), 7)
  await resume(a)
  await a.waitForSelector('.ivory.sealed')
  assert.equal(await a.locator('.ivory.sealed .value').innerText(), '1')
  assert.equal(await a.locator('[data-do="act"]').count(), 0)
  await shoot(a, 'sealed-recovered')
  for (let i = 1; i <= 7; i++) {
    if (i !== 1) await card(a, i).click()
    await card(b, 8 - i).tap()
    if (i < 7) {
      await card(a, i + 1).waitFor()
      if (i === 1) await shoot(b, 'round-two')
    }
  }
  await rematch(a, b, 'crown')
  console.log(
    'Crown & Ash · sealed reload, private hands, seven turns, cancellation, consent and fresh table',
  )
  await seat(a, b, 'orbit')
  await a.waitForSelector('.cell[data-do="act"]')
  assert.equal(await b.locator('.cell[data-do="act"]').count(), 0)
  await act(a, 'act')
  await b.waitForSelector('.cell[data-do="act"]')
  await concede(b)
  await rematch(a, b, 'orbit')
  console.log('Orbit · two seats, board handoff, concession and rematch controls')
  // Use a fresh independent recipient in the Arena for both Refectory
  // tables. An invitation previously put their return point inside a bench.
  await a.click('#tools [data-do=settings]')
  await a.selectOption('#travel', 'direct')
  await a.click('.close')
  for (const id of ['sow', 'tower']) {
    const guest = await start(true)
    await a.keyboard.press('j')
    await a.selectOption('#whichSeason', '1')
    await a.click('.journal details:has([data-v="' + id + '"]) summary')
    await a.click('.journal [data-do=sit][data-v="' + id + '"]')
    await a.click('[data-v="private"]')
    const code = await a.innerText('.code')
    await guest.goto(base + '/#join=' + code)
    await act(guest, 'acceptLink')
    await guest.waitForSelector('.tabletop[data-game="' + id + '"]')
    const check = async () =>
      guest.evaluate(async (id) => {
        const { me } = await import('/world.js')
        const { table, clear, sight, roomAt } = await import('/plan.js')
        const t = table(id),
          room = roomAt(me.x, me.z)
        return { legal: clear(me.x, me.z), room: room?.id, canSee: sight(me, t, room) }
      }, id)
    const expected = { legal: true, room: 'kitchen', canSee: true }
    assert.deepEqual(await check(), expected)
    await concede(guest)
    for (const p of [a, guest]) {
      await act(p, 'dismiss')
      await p.waitForSelector('#roomAccess [data-v="' + id + '"]')
    }
    assert.deepEqual(await check(), expected)
    await shoot(guest, 'landed-' + id)
    await guest.close()
  }
  console.log('Both invitation landings and both exits cleared the Refectory furniture.')
  assert.deepEqual(errors, [])
} catch (error) {
  if (a) await shoot(a, 'error-host')
  if (b) await shoot(b, 'error-guest')
  throw error
} finally {
  await browser.close()
}
