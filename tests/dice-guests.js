// Two guests, one invited throw, a reload with a private choice and a full
// five-round result. Use a disposable local server with the Arena open.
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
const act = (p, verb) =>
  p
    .locator('[data-do="' + verb + '"]')
    .first()
    .click()
const resume = async (p) => {
  await p.reload()
  await ready(p)
  if (!(await p.locator('.tabletop').count())) await p.click('#roomAccess [data-do=interact]')
  await p.waitForSelector('.tabletop')
}
const pips = async (p, selector) =>
  p.locator(selector + ' .diceFace').evaluateAll((els) => els.map((e) => e.childElementCount))
const kept = (p) => pips(p, '.hand.keep-throw .throw-dice')
const hand = (p) => pips(p, '.hand .die')
const dress = async (p, index) => {
  await p.locator('[data-do=profile]:visible').first().click()
  await act(p, 'wardrobe')
  const outfit = '[data-do=wear][data-v="' + index + '"]'
  await p.click(outfit)
  await p.waitForSelector(outfit + '[aria-pressed=true]')
  await p.click('.close')
}
const portraits = (p) =>
  p
    .locator('.score .rival .seat-mask')
    .evaluateAll((masks) =>
      masks.map((m) => Number(m.style.getPropertyValue('--mask').match(/guest-(\d+)/)?.[1])),
    )
let a, b
try {
  a = await start(false)
  b = await start(true)
  await dress(a, 0)
  await dress(b, 7)
  await a.click('#tools [data-do=settings]')
  await a.selectOption('#travel', 'direct')
  await a.click('.close')
  await a.keyboard.press('j')
  await a.selectOption('#whichSeason', '1')
  const details = a.locator('.journal details:has([data-v="dice"])').first()
  if (!(await details.evaluate((el) => el.open))) await details.locator('summary').first().click()
  await a.click('.journal [data-do=sit][data-v=dice]')
  await a.click('[data-v="private"]')
  const code = await a.innerText('.code')
  await b.goto(base + '/#join=' + code)
  await act(b, 'acceptLink')
  let first, second, initial
  for (let round = 0; round < 5; round++) {
    for (const p of [a, b])
      await p.waitForSelector('.tabletop[data-game=dice][data-phase=turn] .hand .die')
    first = await hand(a)
    second = await hand(b)
    if (round === 0) {
      initial = [...second]
      assert.deepEqual(await portraits(a), [0, 7])
      assert.deepEqual(await portraits(b), [7, 0])
    }
    assert.equal(first.length, 4)
    assert.equal(second.length, 4)
    const i = round % 4
    await b.locator('.hand .die').nth(i).tap()
    await b.waitForSelector('.hand.keep-throw')
    const discarded = second.splice(i, 1)
    assert.deepEqual(await pips(b, '.hand .kept-face'), discarded)
    assert.deepEqual(await kept(b), second)
    assert.deepEqual(await hand(a), first)
    assert.equal(await a.locator('.throw-dice').count(), 0)
    if (round === 1) {
      await resume(b)
      await b.waitForSelector('.hand.keep-throw')
      assert.deepEqual(await kept(b), second)
      assert.deepEqual(await portraits(b), [7, 0])
      await shoot(b, 'dice-after-reload')
    }
    await a
      .locator('.hand .die')
      .nth(3 - i)
      .click()
    first.splice(3 - i, 1)
  }
  for (const p of [a, b]) await p.waitForSelector('.tabletop[data-phase=result] .last-throw')
  assert.deepEqual(await pips(a, '.last-throw'), first.concat(second))
  assert.deepEqual(await pips(b, '.last-throw'), second.concat(first))
  await shoot(b, 'dice-result')
  const score = (await b.locator('.score .rival strong').allTextContents()).join(' – ')
  await act(b, 'review')
  await b.waitForSelector('.record-turn')
  assert.match(await b.innerText('.review-nav'), /Move 1 of 5/)
  assert.ok((await b.innerText('.record-total b')).endsWith(score))
  assert.deepEqual(await pips(b, '.record-dice'), initial)
  assert.match(await b.innerText('.record-turn h3'), new RegExp('You discarded ' + initial[0]))
  assert.deepEqual(await pips(b, '.record-dice .dropped'), [initial[0]])
  await shoot(b, 'dice-review')
  console.log(
    'Dice · Two guests via private invitation, 5 actual rounds. Discard checks, reload with kept dice, paired result ordering and five decisions.',
  )
  assert.deepEqual(errors, [])
} catch (err) {
  if (a) await shoot(a, 'fail-a')
  if (b) await shoot(b, 'fail-b')
  throw err
} finally {
  await browser.close()
}
