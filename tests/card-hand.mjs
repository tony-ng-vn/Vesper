// Real mouse, keyboard and touch streams at one private, disposable table.
// Run with node tests/card-hand.mjs. No gameplay or server stubs.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { chrome, withHouse } from '../bench/local.mjs'

const browser = await chromium.launch({
  executablePath: chrome,
  args: ['--disable-webgl', '--disable-gpu', '--no-sandbox'],
})
const errors = []
const card = (n) => '.hand button[data-v="' + n + '"]'
const raised = '.hand .raised'
const order = async (page) => (await page.locator('.hand .value').allTextContents()).join('')
const point = async (page, rank) => {
  const { x, y, width, height } = await page.locator(card(rank)).boundingBox()
  return [x + width / 2, y + height / 2]
}
const settle = (page) =>
  page.waitForFunction(() => {
    const row = document.querySelector('.hand')
    return row && !row.getAnimations({ subtree: true }).length
  })
async function checkLift(page, rank, shot) {
  await page.waitForSelector(raised)
  await settle(page)
  const info = await page.locator(raised).evaluate((c) => {
    const r = c.getBoundingClientRect()
    const prompt = document.querySelector('.royal-prompt')
    return {
      rank: c.dataset.v,
      scale: r.height / c.offsetHeight,
      above: r.top - prompt.getBoundingClientRect().bottom,
      edge: Math.min(r.left, innerWidth - r.right),
      below:
        (document.querySelector('.royal-recap')?.getBoundingClientRect().top ?? innerHeight) - r.bottom,
      time: prompt.querySelector('#timer').textContent,
    }
  })
  assert.equal(info.rank, String(rank))
  assert.ok(
    info.scale > 1 && info.above >= 0 && info.edge > 0 && info.below >= 0 && info.time,
    JSON.stringify(info),
  )
  if (process.env.SHOTS && shot)
    await page.screenshot({ path: process.env.SHOTS + '/' + shot + '.png' })
}
const key = (p, key) => p.keyboard.press(key)
try {
  await withHouse(async ({ url }) => {
    const a = await browser.newPage({ viewport: { width: 1240, height: 780 } })
    const b = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })
    const moves = []
    for (const p of [a, b]) {
      p.setDefaultTimeout(30000)
      p.on('pageerror', (e) => errors.push(String(e)))
      p.on('websocket', (ws) =>
        ws.on('framesent', ({ payload }) => {
          if (typeof payload === 'string' && payload.includes('"verb":"act"'))
            moves.push(JSON.parse(payload.slice(payload.indexOf('[')))[1].id)
        }),
      )
      await p.addInitScript(() => {
        localStorage.vesperPrefs = JSON.stringify({ quality: 'rooms', travel: 'direct' })
      })
    }
    await a.goto(url)
    await a.click('#roomAccess [data-v=crown]')
    await a.click('[data-v=private]')
    await b.goto(url + '/#join=' + (await a.innerText('.code')))
    await b.tap('[data-do=acceptLink]')
    for (const p of [a, b]) await p.waitForSelector('.royal-prompt #timer:not(:empty)')

    // Measure the real handler separately from waiting for a frame on a busy machine.
    await a.evaluate(() => {
      window.timings = { input: [], frame: [] }
      const row = document.querySelector('.hand')
      let start
      row.addEventListener(
        'pointermove',
        () => {
          start = performance.now()
        },
        true,
      )
      row.addEventListener('pointermove', () => {
        if (!row.querySelector('.raised')) return
        const t = start
        timings.input.push(performance.now() - t)
        requestAnimationFrame(() => timings.frame.push(performance.now() - t))
      })
    })
    const [x, y] = await point(a, 7)
    const [left] = await point(a, 1)
    await a.mouse.move(x, y)
    await a.mouse.down()
    await checkLift(a, 7, 'inspect')
    await a.mouse.up()
    await settle(a)
    assert.equal(await order(a), '1234567')
    await a.mouse.down()
    await a.mouse.move(left, y - 15, { steps: 24 })
    await checkLift(a, 7, 'slide')
    await a.mouse.up()
    await settle(a)
    assert.equal(await order(a), '7123456')
    assert.equal(await order(b), '1234567')
    console.log(
      'Drag ms',
      await a.evaluate(() =>
        Object.fromEntries(
          Object.entries(timings).map(([label, values]) => {
            values.sort((a, b) => a - b)
            return [
              label,
              {
                count: values.length,
                median: values[Math.floor(values.length / 2)],
                max: values.at(-1),
              },
            ]
          }),
        ),
      ),
    )

    // Escape must also disarm the compatibility click on physical release.
    await a.mouse.move(...(await point(a, 2)))
    await a.mouse.down()
    await a.mouse.move(...(await point(a, 6)))
    await a.waitForSelector(raised)
    await key(a, 'Escape')
    await a.mouse.up()
    await settle(a)
    assert.equal(await order(a), '7123456')
    await a.focus(card(5))
    await key(a, 'ArrowUp')
    await key(a, 'ArrowLeft')
    await key(a, 'Escape')
    await settle(a)
    assert.equal(await order(a), '7123456')
    await key(a, 'ArrowUp')
    await key(a, 'ArrowRight')
    await checkLift(a, 5, 'keys')
    await key(a, 'ArrowDown')
    assert.equal(await order(a), '7123465')
    assert.ok(await a.locator(card(5)).evaluate((c) => c === document.activeElement))
    await key(a, 'ArrowLeft')
    assert.ok(await a.locator(card(6)).evaluate((c) => c === document.activeElement))
    await a.click('.royal-bar [data-do=rules]')
    await a.click('.rules [data-do=rules]')
    assert.equal(await order(a), '7123465')

    const client = await b.context().newCDPSession(b)
    const touch = (type, xy) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: xy ? [{ x: xy[0], y: xy[1] }] : [],
      })
    const pick = async (rank) => touch('touchStart', await point(b, rank))
    const move = async (rank) => touch('touchMove', await point(b, rank))
    await pick(4)
    await checkLift(b, 4, 'phone')
    await touch('touchEnd')
    await settle(b)
    assert.equal(await order(b), '1234567')
    await pick(1)
    await move(6)
    await b.waitForSelector(raised)
    await touch('touchCancel')
    await settle(b)
    assert.equal(await order(b), '1234567')
    await pick(2)
    await move(5)
    await b.waitForSelector(raised)
    await b.setViewportSize({ width: 667, height: 375 })
    await b.waitForSelector(raised, { state: 'detached' })
    await touch('touchEnd')
    await settle(b)
    assert.equal(await order(b), '1234567')
    await b.emulateMedia({ reducedMotion: 'reduce' })
    await pick(1)
    await move(7)
    await checkLift(b, 1, 'landscape')
    await touch('touchEnd')
    assert.equal(await b.locator('.hand').evaluate((h) => h.getAnimations({ subtree: true }).length), 0)
    assert.equal(await order(b), '2345671')
    assert.deepEqual(moves, [])

    // Acknowledgement must retain both the hand order and the exact rank.
    // The other seat cannot see the choice or the private ordering.
    await a.click(card(7))
    await a.waitForSelector('.ivory.sealed')
    assert.equal(await a.innerText('.ivory.sealed .value'), '7')
    assert.equal(await order(a), '7123465')
    assert.equal(await b.locator('.sealed,[aria-busy]').count(), 0)
    assert.equal(await order(b), '2345671')
    await b.tap(card(1))
    await a.waitForSelector('.royal-recap')
    await b.waitForSelector('.royal-recap')
    assert.deepEqual(moves, ['7', '1'])
    assert.equal(await order(a), '123465')
    assert.equal(await order(b), '234567')
    assert.equal(await a.innerText('.mine-seat strong'), '3')
    assert.equal(await b.innerText('.mine-seat strong'), '0')
    for (const [width, height] of [
      [320, 568],
      [568, 320],
    ]) {
      await b.setViewportSize({ width, height })
      await settle(b)
      await pick(3)
      await checkLift(b, 3, 'small-' + width)
      await touch('touchEnd')
    }
    await a.focus(card(1))
    await key(a, 'Enter')
    await a.waitForSelector('.ivory.sealed')
    assert.equal(await a.innerText('.ivory.sealed .value'), '1')
    assert.deepEqual(moves, ['7', '1', '1'])
    assert.deepEqual(errors, [])
    console.log(
      'Private order, interruptions, native activation, rival isolation and dealer score passed.',
    )
  })
} finally {
  await browser.close()
}
