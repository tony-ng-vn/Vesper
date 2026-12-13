// A disposable, loopback-only house. Both seats agree to play a given seal
// so that one side earns the bonus on both a hit and a miss.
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
const pages = []
const ready = (p) => p.waitForSelector('#loading[hidden]', { state: 'attached' })
const press = (p, s) => p.locator(s).first().click()
const rules = (p) => press(p, '[data-do=rules]')
const shot = async (p, name) => {
  if (dir) await p.screenshot({ path: dir + '/' + name + '.png', animations: 'disabled' })
}
const open = async (mobile) => {
  const p = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    reducedMotion: 'reduce',
    hasTouch: mobile,
    isMobile: mobile,
  })
  pages.push(p)
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(30000)
  await p.goto(base)
  await ready(p)
  return p
}
const question = async (p, round) => {
  const content = p.locator('.score-question')
  const toggle = content.locator('summary')
  assert.match(await toggle.innerText(), new RegExp('Round ' + round + '\\b'))
  await toggle.focus()
  if (pages[0] === p) await p.keyboard.press('Enter')
  else await toggle.tap()
  await p.waitForSelector('.score-question[open]')
  assert.ok(await content.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  const body = await content.innerText()
  assert.doesNotMatch(body, /undefined|NaN|Infinity/)
  return body
}
try {
  const a = await open(false)
  const b = await open(true)
  await press(a, '#tools [data-do=settings]')
  await a.selectOption('#travel', 'direct')
  await press(a, '.close')
  await a.keyboard.press('j')
  await a.fill('#filter', 'Masquerade')
  await press(a, 'summary')
  await press(a, '.journal [data-do=sit][data-v=veil]')
  await press(a, '[data-v=private]')
  await b.goto(base + '/#join=' + (await a.innerText('.code')))
  await press(b, '[data-do=acceptLink]')
  const text = []
  for (let round = 1; round <= 6; round++) {
    const keeper = round % 2 ? a : b,
      spy = keeper === a ? b : a
    for (const p of pages) await p.waitForSelector('[data-do=act]')
    const seal = (await keeper.innerText('.hint')).match(/True seal (Sun|Moon|Star)/)[1]
    const choice = (['Sun', 'Moon', 'Star'].indexOf(seal) + (keeper === a ? 0 : 1)) % 3
    const move = (p) => press(p, '[data-do=act][data-v="' + choice + '"]')
    await move(keeper)
    if (round === 1) {
      await rules(spy)
      assert.equal(await spy.locator('.score-question').count(), 0)
      await rules(spy)
    }
    await move(spy)
    for (const p of pages) {
      await p.waitForSelector(
        round === 6 ? '[data-do=review]' : '.matchTitle:has-text("Round ' + (round + 1) + '")',
      )
      await rules(p)
      if (round === 1) await shot(p, (p === a ? 'desk' : 'phone') + '-closed')
      const body = await question(p, round)
      assert.match(body, keeper === a ? /both of us score/ : /Keeper earn 2/)
      if (round === 1) {
        assert.match(body, p === a ? /You · Keeper \+1/ : /You · Spy \+3/)
        await shot(p, p === a ? 'desk' : 'phone')
      }
      if (round === 6)
        assert.equal(
          (await p.innerText('.matchTitle [role=status]')).trim(),
          p === a ? '3 – 15' : '15 – 3',
        )
      if (p === b) text.push(body)
      await rules(p)
    }
    if (round === 1) {
      await b.reload()
      await ready(b)
      if (!(await b.locator('.tabletop').count())) await press(b, '#roomAccess [data-do=interact]')
      await rules(b)
      assert.equal(await question(b, 1), text[0])
      await rules(b)
    }
  }
  await press(b, '[data-do=review]')
  await b.waitForSelector('.record-turn')
  for (const [j, body] of text.entries()) {
    if (j) await press(b, '[data-do=reviewStep][data-v="1"]')
    assert.equal(await question(b, j + 1), body)
    if (!j) await shot(b, 'review')
  }
  await press(b, '.chronicle [data-do=interact]')
  for (const p of pages) {
    await press(p, '[data-do=dismiss]')
    await p.waitForSelector('#hud:visible')
  }
  // Give every tile to the first seat. In any order, the last one closes
  // at least two lines. Compare the public example with actual settlement.
  await a.keyboard.press('j')
  await a.fill('#filter', 'Guild Marks')
  await press(a, 'summary')
  await press(a, '.journal [data-do=sit][data-v=bingo]')
  await press(a, '[data-v=private]')
  await b.goto(base + '/#join=' + (await a.innerText('.code')))
  await press(b, '[data-do=acceptLink]')
  const bid = (p, amount) => press(p, '[data-do=act][data-v="' + amount + '"]')
  const advance = async (round) => {
    for (const p of pages) await p.waitForSelector('.matchTitle:has-text("Round ' + round + '")')
  }
  for (let n = 1; n <= 8; n++) {
    await advance(n)
    await bid(a, 1)
    await bid(b, 0)
  }
  await advance(9)
  await rules(b)
  await b.locator('.guild-question summary').tap()
  const offer = await b.innerText('.guild-question')
  const gain = offer.match(/they earn (9|13|17) points/)[1]
  await shot(b, 'tile-preview')
  await b.setViewportSize({ width: 320, height: 568 })
  await b.locator('.score-question:not(.guild-question) summary').tap()
  await b.locator('.guild-question summary').tap()
  await b.waitForFunction(() => {
    const el = document.querySelector('.guild-question[open]')
    const r = el?.getBoundingClientRect()
    return r && r.top >= 0 && r.bottom <= innerHeight && el.scrollWidth <= el.clientWidth + 1
  })
  assert.equal(await b.locator('.score-question[open]').count(), 1)
  const clear = await b.evaluate(() => {
    const top = document.querySelector('.rules').getBoundingClientRect().top
    const coins = [...document.querySelectorAll('.score .rival strong')]
    if (coins.length !== 2) return false
    return coins.every((coin) => {
      const range = document.createRange()
      range.selectNodeContents(coin)
      return range.getClientRects().length === 1 && coin.getBoundingClientRect().bottom < top
    })
  })
  assert.ok(clear, 'Both scores use one line above the rules.')
  await shot(b, 'tile-compact')
  await b.setViewportSize({ width: 390, height: 844 })
  await bid(a, 1)
  await a.waitForSelector('[data-phase=sealed]')
  await rules(a)
  assert.equal(await a.locator('.guild-question').count(), 0)
  assert.equal(await b.innerText('.guild-question'), offer)
  await rules(b)
  await bid(b, 0)
  await b.waitForSelector('[data-do=review]')
  await rules(b)
  assert.equal(await b.locator('.guild-question').count(), 0)
  assert.ok((await question(b, 9)).includes('Rival +' + gain))
  await shot(b, 'tile-result')
  assert.deepEqual(errors, [])
  console.log(
    'Two guests, six reveals, one reload, six identical review explanations and both final score orders.',
  )
  console.log('Guild Marks last tile matched the public example for ' + gain + ' points.')
} catch (e) {
  for (const [i, p] of pages.entries()) {
    console.error(await p.locator('body').innerText())
    await shot(p, 'error' + i)
  }
  throw e
} finally {
  await browser.close()
}
