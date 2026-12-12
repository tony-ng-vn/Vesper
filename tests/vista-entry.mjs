// Hold the view through the arch and the vista behind the new guest.
// A material behind the camera must never delay the first visible room.
// Run from the source directory with node tests/vista-entry.mjs.
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'
import { withHouse, chrome } from '../bench/local.mjs'

const browser = await chromium.launch({
  executablePath: chrome,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  await withHouse(async (conn) => {
    const page = await browser.newPage({
      viewport: { width: 720, height: 480 },
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(75000)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    const paths = ['tunnel', 'promenade'].map((id) => '**/materials/views/' + id + '.vst')
    const gates = paths.map(() => Promise.withResolvers())
    let watches = 0
    page.on('request', (request) => {
      if (request.url().endsWith('/materials/watch.bin')) watches++
    })
    try {
      for (const [i, path] of paths.entries())
        await page.route(path, async (route) => {
          await gates[i].promise
          await route.continue().catch(() => {})
        })
      await Promise.all([
        ...paths.map((path) => page.waitForRequest(path)),
        page.goto(conn.url, { waitUntil: 'domcontentloaded' }),
      ])
      await page.waitForSelector('#roomAccess button[data-v=crown]:visible')
      assert.ok(await page.isHidden('#view'), 'the visible opening is still incomplete')
      gates[0].resolve()
      await page.waitForSelector('#focus [data-do=interact]:visible')
      assert.ok(await page.isVisible('#view'))
      assert.equal(await page.innerText('#room'), 'Grand Arena')
      assert.equal(watches, 0)
      const garden = page.waitForResponse(paths[1], { timeout: 6000 })
      gates[1].resolve()
      assert.equal((await garden).status(), 200, 'the view behind the guest must still arrive')
      console.log('Arena opened with the garden response still held behind the camera.')

      // Now take a real direct transfer with its floor delayed. The first
      // draw of this new room must get the same protection as initial entry.
      await page.click('#tools [data-do=settings]')
      await page.selectOption('#travel', 'direct')
      await page.keyboard.press('Escape')
      const floor = '**/materials/cards-bake.png'
      const map = Promise.withResolvers()
      gates.push(map)
      await page.route(floor, async (route) => {
        await map.promise
        await route.continue().catch(() => {})
      })
      await page.keyboard.press('m')
      await Promise.all([page.waitForRequest(floor), page.click('.floor [data-v=cards]')])
      await page.keyboard.press('j')
      await page.waitForSelector('#filter')
      await page.keyboard.press('Escape')
      await page.waitForSelector('#roomAccess [data-v=river]:visible')
      assert.ok(await page.isHidden('#view'))
      assert.equal(await page.innerText('#room'), 'Card Salon')

      // Leave the first destination while its request is still blocked.
      // The Library can render independently, and a later reply must
      // never evict the chair claimed at a different table.
      await page.keyboard.press('m')
      await page.click('.floor [data-v=library]')
      await page.waitForFunction(
        () =>
          !document.getElementById('view').hidden &&
          document.getElementById('room').textContent === 'The Library',
      )
      await page.keyboard.press('j')
      await page.fill('#filter', 'Crown')
      await page.click('.journal details:has([data-v=crown]) summary')
      await page.click('.listing [data-do=sit][data-v=crown]')
      await page.waitForFunction(() =>
        document.getElementById('seatPlace')?.textContent.includes('Chair'),
      )
      const chair = () => page.evaluate(async () => (await import('/navigation.js')).seated()?.id)
      const before = await chair()
      assert.match(before, /^crown-/)
      const late = page.waitForResponse(floor)
      map.resolve()
      assert.equal((await late).status(), 200)
      await page.evaluate(() => new Promise(requestAnimationFrame))
      assert.equal(await chair(), before)
      assert.ok(await page.isVisible('#seatPlace'))
      assert.deepEqual(errors, [])
      console.log('The Library and Crown chair stayed available with a late Card Salon floor.')
    } finally {
      for (const gate of gates) gate.resolve()
    }
  })
} finally {
  await browser.close()
}
