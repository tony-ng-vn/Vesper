// A disposable preview and fresh guest. No browser-side game or server
// test hooks. Optional SHOTS saves the actual table at the chosen widths.
import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { servers } from './continuity-fixture.js'

test(
  'Try a bid, unmask a rival, finish the study and return to the house',
  { timeout: 220000 },
  async (t) => {
    const host = await servers(t, 'preview')()
    const browser = await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox', '--disable-webgl', '--disable-gpu', '--disable-background-networking'],
    })
    t.after(() => browser.close())
    const page = await browser.newPage({
      reducedMotion: 'reduce',
      viewport: { width: 1280, height: 800 },
    })
    const errors = [],
      files = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => files.push(new URL(r.url()).pathname))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    })
    page.setDefaultTimeout(18000)
    await page.addInitScript(
      () =>
        (localStorage.vesperPrefs = JSON.stringify({
          quality: 'rooms',
          travel: 'direct',
          muted: true,
          motion: 'still',
        })),
    )
    const button = (key) => page.locator('[data-do="' + key + '"]:visible').first()
    const act = (id) => page.locator('.hand [data-v="' + id + '"]').click()
    async function check(stage) {
      await page.evaluate(() => document.fonts.ready)
      for (const size of (process.env.SIZES || '1280x800,390x844').split(',')) {
        const [width, height] = size.split('x').map(Number)
        await page.setViewportSize({ width, height })
        const clipped = await page
          .locator(
            '#modal :is(.panel,.tabletop,.study-note,.reading-test,.study-intro,.study-result,.study-result table,.reading-test table,.study-pick,.study-odds,.book-pair,.btn)',
          )
          .evaluateAll((items) =>
            items
              .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2)
              .map((el) => el.className + ' ' + el.scrollWidth + '/' + el.clientWidth),
          )
        if (process.env.SHOTS)
          await page.screenshot({
            path: process.env.SHOTS + '/' + stage + '-' + size + '.png',
            animations: 'disabled',
          })
        assert.deepEqual(clipped, [], stage + ' at ' + size)
        if (['result', 'redraw'].includes(stage) && height >= 800 && width >= 375) {
          const onTable = await button('repeatStudy').evaluate(
            (el) =>
              el.getBoundingClientRect().bottom <=
              el.closest('.tabletop').getBoundingClientRect().bottom,
          )
          assert(onTable, stage + ' controls at ' + size)
        }
      }
    }
    await page.goto(host.url)
    await page.waitForSelector('#loading[hidden]', { state: 'attached' })
    await page.keyboard.press('j')
    await page.locator('#filter').fill("Liar's Dice")
    await page.locator('.journal summary').filter({ hasText: 'Liar' }).click()
    await page.locator('.journal [data-do=sit][data-v=doubt]').click()
    await button('study').waitFor()
    assert(!files.some((s) => s.startsWith('/dice-')))
    await check('seat')
    await button('study').press('Space')
    await page.locator('#scoutClaim').selectOption('2')
    await page.waitForFunction(() =>
      Array.from(document.styleSheets).some((s) => s.href?.endsWith('/dice-study.css')),
    )
    assert.match(await page.locator('.book-pair').innerText(), /200 of 216/)
    await check('scout')
    await page.locator('#scoutRoll').selectOption('112')
    assert.deepEqual(await page.locator('.book-pair strong').allTextContents(), ['2 × 2', '2 × 1'])
    await button('startStudy').click()
    await page.locator('[data-game=doubt] .hand [data-v="2"]').waitFor()
    assert.equal(await page.locator('.hand [data-do=act]').count(), 36)
    assert.equal(await page.locator('.strip [aria-label="Die showing 1"]').count(), 3)
    await check('opening')
    await act('2')
    await page.locator('.study-note summary').click()
    assert.match(await page.locator('.study-note').innerText(), /A challenge wins/)
    await check('reply')
    await act('check')
    await page.locator('.reading-test').waitFor()
    assert.equal(await page.locator('.hand [data-do=act]').count(), 0)
    assert.equal(await page.locator('.rival:not(.you) span').textContent(), 'Masked rival')
    const table = await page.locator('.reading-test tbody').textContent()
    await page.reload()
    await page.locator('.reading-test').waitFor()
    assert.equal(await page.locator('.reading-test tbody').textContent(), table)
    await check('question')
    const answer = await page.locator('.reading-test tbody tr').evaluateAll((rows) => {
      const [a, b] = [1, 2].map((i) =>
        rows.every((row) => row.cells[i].textContent === row.cells[3].textContent),
      )
      return a && b ? 2 : a ? 0 : 1
    })
    assert.equal(await page.locator(':focus').getAttribute('id'), 'studyQuestion')
    await page.keyboard.press('Tab')
    assert.equal(await page.locator(':focus').getAttribute('data-answer'), '0')
    await page.locator('[data-answer="' + answer + '"]').click()
    assert.match(await page.locator('.study-pick').innerText(), /Good read/)
    await check('identity')
    await page.locator('[data-answer=next]').click()
    await page.locator('.study-note summary').click()
    assert.match(
      await page.locator('.study-note').innerText(),
      answer === 2 ? /Each case/ : /With only this round/,
    )
    await act('check')
    await page.locator('.study-result, .hand [data-v="2"]').first().waitFor()
    if (!(await page.locator('.study-result').count())) {
      await act('2')
      await act('check')
    }
    await page.locator('.study-result').waitFor()
    assert.equal(await page.locator('[data-do=review]').count(), 0)
    assert.match(await page.locator('.study-odds').innerText(), /96\.65%/)
    assert.match(await page.locator('.counter-study').innerText(), /They bid.*The coach/)
    await check('result')
    await page.locator('#studyBid').selectOption('36')
    assert.equal(await page.locator('.study-odds tbody tr').count(), 3)
    assert.match(await page.locator('.counter-study').innerText(), /challenge/)
    await page.locator('.compare-study input').press('Space')
    assert.match(await page.locator('.study-odds').innerText(), /93\.75%/)
    await check('redraw')
    await page.locator('.compare-study input').uncheck()
    assert.match(await page.locator('.study-odds').innerText(), /96\.65%/)
    await button('repeatStudy').click()
    await page.locator('[data-game=doubt] .hand [data-v="1"]').waitFor()
    // Every book challenges six sixes. Picking either name is a mistake,
    // and no hidden identity can surface after this public reveal.
    await act('36')
    await page.locator('[data-answer="0"]').click()
    assert.match(await page.locator('.study-pick').innerText(), /Both would/)
    assert.doesNotMatch(await page.locator('.study-pick').innerText(), /Good read/)
    await page.locator('[data-answer=next]').click()
    assert.equal(await page.locator('.rival:not(.you) span').textContent(), 'Masked rival')
    await page.locator('.study-note summary').click()
    assert.match(await page.locator('.study-note').innerText(), /Each case/)
    await button('confirmResign').click()
    await button('resign').click()
    await button('dismiss').waitFor()
    assert.equal(await page.locator('.study-result').count(), 0)
    await button('dismiss').click()
    await page.locator('#hud').waitFor()
    assert.deepEqual(errors, [])
  },
)
