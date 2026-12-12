// Two independent guest sessions and a disposable server. The first tab reloads
// at the earliest possible moment after dismissal, before its next animation.
// Run with SOURCE_DIR set to the checkout being exercised.
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'
import { withHouse, chrome, save } from '../bench/local.mjs'

const width = 1088, height = 680
const browser = await chromium.launch({
  executablePath: chrome,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  await withHouse(async (conn) => {
    const first = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    const second = await browser.newPage({
      hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
    })
    await second.addInitScript(() => {
      localStorage.vesperPrefs = JSON.stringify({ quality: 'rooms' })
    })
    const errors = []
    for (const p of [first, second]) {
      p.setDefaultTimeout(75000)
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('response', (r) => {
        if (r.status() >= 400) errors.push([r.status(), new URL(r.url()).pathname])
      })
    }
    const warm = []
    let visits = 0
    first.on('request', (request) => {
      if (request.isNavigationRequest() && request.frame() === first.mainFrame()) visits++
      if (visits !== 2) return
      const path = new URL(request.url()).pathname
      if (/^\/materials\/(?:(?:wear|bounce|baize)\/(?:home|library)\.|(?:home|library)-bake\.|parquet\.|furnish-)/.test(path))
        warm.push(path)
    })
    const ready = (page) => page.waitForSelector('#loading[hidden]', { state: 'attached' })
    const view = () => first.waitForFunction(() => {
      const canvas = document.getElementById('view')
      return !!canvas && !canvas.hidden && canvas.width > 320
    })
    const position = (page) => page.evaluate(async () => {
      const { me, seated } = await import('/navigation.js')
      const { clear } = await import('/plan.js')
      return { ...me, seat: seated()?.id || null, clear: clear(me.x, me.z) }
    })
    await first.goto(conn.url)
    await ready(first)
    await view()
    await first.waitForSelector('#focus [data-do=interact]')
    await first.keyboard.press('j')
    await first.fill('#filter', 'Crown')
    await first.keyboard.press('Escape')
    await first.keyboard.press('m')
    await first.waitForSelector('.floor')
    await first.keyboard.press('Escape')
    await first.waitForSelector('#hud')
    const t = performance.now()
    await first.keyboard.press('e')
    await first.waitForSelector('#seatPlace')
    const confirmed = Math.round(performance.now() - t)
    const seated = await position(first)
    assert.ok(seated.clear && seated.seat?.startsWith('crown-'))

    await second.goto(conn.url)
    await ready(second)
    await second.tap('#roomAccess [data-v=crown]')
    await second.waitForSelector('#seatPlace')
    const other = await position(second)
    assert.ok(other.clear && other.seat?.startsWith('crown-'))
    assert.notEqual(other.seat, seated.seat)
    await first.click('[data-v=private]')
    await second.fill('#join input', await first.innerText('.code'))
    await second.tap('#join button')
    const card = (n) => '.hand .ivory[data-do=act][data-v="' + n + '"]'
    await first.click(card(1))
    await first.waitForSelector('.ivory.sealed')
    assert.equal(await second.locator('.ivory.sealed').count(), 0)
    await second.tap(card(7))
    await first.waitForSelector(card(2))
    await first.click('[data-do=confirmResign]')
    await first.click('[data-do=resign]')
    await second.waitForSelector('.royal-result')
    await first.waitForSelector('[data-do=dismiss]')
    await first.evaluate(() => {
      const modal = document.getElementById('modal')
      const changes = new MutationObserver(() => {
        if (!modal.hidden || document.getElementById('status').textContent !== 'Exploring') return
        changes.disconnect()
        location.reload()
      })
      changes.observe(modal, { attributes: true, attributeFilter: ['hidden'] })
    })
    await Promise.all([first.waitForEvent('framenavigated'), first.click('[data-do=dismiss]')])
    await ready(first)
    await view()
    const standing = await position(first)
    const focus = await first.innerText('#focus')
    const partner = await position(second)
    await conn.quiet(200, 30000)
    const result = { confirmed, seated, other, standing, focus, partner, visits, warm, errors }
    console.log(result)
    await save('return', result)
    assert.equal(visits, 2)
    assert.equal(partner.seat, other.seat)
    assert.equal(standing.seat, null)
    assert.equal(standing.clear, true)
    assert.deepEqual([standing.x, standing.z], [seated.x, seated.z])
    assert.equal(standing.yaw, Math.atan2(seated.x, seated.z))
    assert.match(focus, /Crown & Ash/)
    assert.deepEqual(warm, [])
    assert.deepEqual(errors, [])
    await second.tap('[data-do=dismiss]')
    await second.waitForSelector('#roomAccess [data-v=crown]')
  }, { preview: process.env.PREVIEW === '1' })
} finally {
  await browser.close()
}
