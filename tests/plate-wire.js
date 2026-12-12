// Ordinary cold navigation and seven legal actions. This run does not
// intercept, rewrite, cache-bust or prefetch any resource.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
const out = process.env.SHOTS || 'captures/plate-wire'
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const sizes = (process.env.SIZES || '390x844,1280x800,1920x1080,390x844x3').split(',')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl', '--disable-gpu', '--mute-audio'],
})
mkdirSync(out, { recursive: true })
try {
  for (const size of sizes) {
    const [width, height, dpr = 1] = size.split('x').map(Number)
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 700,
      isMobile: width < 700,
      deviceScaleFactor: dpr,
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(75000)
    const errors = [],
      log = [],
      requests = new Map()
    const session = await page.context().newCDPSession(page)
    await session.send('Network.enable')
    session.on('Network.responseReceived', (e) => {
      const url = new URL(e.response.url)
      if (url.origin === base && /\.(webp|css|js)$/.test(url.pathname)) {
        requests.set(e.requestId, {
          url: url.pathname,
          status: e.response.status,
          bytes: Number(e.response.headers['Content-Length'] || 0),
          cache: e.response.fromDiskCache,
        })
      }
    })
    session.on('Network.loadingFinished', (e) => {
      if (requests.has(e.requestId))
        log.push({ ...requests.get(e.requestId), wire: e.encodedDataLength })
    })
    const click = (q) => page.locator(q).first().click()
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(base)
    await page.waitForSelector('#loading[hidden]', { state: 'attached' })
    const counts = [log.length]
    await click('#roomAccess [data-v=crown]')
    await page.waitForSelector('.players')
    await page.locator('.displayCase img').evaluate((el) => el.decode())
    counts.push(log.length)
    await click('[data-v=practice]')
    await page.waitForSelector('.hand button')
    for (const n of [7, 2, 4, 1, 5, 3, 6]) {
      await click('.hand button[data-v="' + n + '"]')
      await page.waitForFunction((n) => !document.querySelector('.hand button[data-v="' + n + '"]'), n)
    }
    await page.waitForSelector('.royal-result')
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    await click('[data-do=review]')
    await page.waitForSelector('.record-turn .record-hand .chosen')
    const selected = await page
      .locator('.record-turn .record-hand .chosen')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundImage)
    assert.ok(selected.includes('ivory-card.webp'), 'missing review card')
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    await page
      .locator('.record-turn .record-hand .chosen')
      .first()
      .screenshot({
        path: out + '/' + size + '-review.png',
        scale: 'device',
        animations: 'disabled',
      })
    const timing = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((r) => /\.(webp|css|js)$/.test(r.name))
        .map((r) => ({
          url: new URL(r.name).pathname,
          body: r.encodedBodySize,
          decoded: r.decodedBodySize,
          estimatedTransfer: r.transferSize,
        })),
    )
    const artURL = /\/(ivory-(card|ash)|diadem|sovereign(-lit)?|cinder(-lit)?|royal|baize)\.webp$/
    const codeURL = /\/(main\.js|crown\.js|table\.css|tabletop\.js)$/
    const rows = log.filter((x) => artURL.test(x.url))
    const code = log.filter((x) => codeURL.test(x.url))
    const stage = (list) => ({
      hits: list.filter((x) => x.wire > 0).length,
      wire: list.reduce((s, x) => s + x.wire, 0),
      body: list.reduce((s, x) => s + (x.wire > 0 ? x.bytes : 0), 0),
    })
    const report = {
      size,
      counts,
      selected,
      art: stage(rows),
      code: stage(code),
      rows,
      codeRows: code,
      log,
      timing,
      errors,
    }
    writeFileSync(out + '/' + size + '.json', JSON.stringify(report, null, 2))
    console.log(size, report.art, report.code)
    assert.deepEqual(errors, [])
    for (const file of [
      'ivory-card',
      'ivory-ash',
      'diadem',
      'cinder',
      'cinder-lit',
      'sovereign',
      'sovereign-lit',
      'royal',
    ]) {
      const hits = rows.filter((row) => row.url.endsWith('/' + file + '.webp') && row.wire > 0)
      assert.equal(hits.length, 1, file + ' duplicate or missing')
      if (file === 'ivory-card') assert.ok(selected.includes(hits[0].url))
      if (process.env.PLATE_CHECK === '1') {
        const narrow = width <= 480
        const compact =
          file === 'royal'
            ? false
            : file === 'diadem'
              ? (dpr <= 1 && !(width / height <= 1.25 && height >= 1920)) ||
                (narrow && height <= 940 && dpr <= 2)
              : dpr <= 1 || (narrow && dpr <= 2)
        assert.equal(hits[0].url.includes('/compact/'), compact, file + ' density choice at ' + size)
      }
    }
    assert.ok(rows.every((x) => x.status === 200 || x.status === 304))
    await page.close()
  }
} finally {
  await browser.close()
}
