// Use the real journal and world map. Keep all entries available to
// keyboard navigation even when an offscreen cover has not loaded.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl', '--disable-gpu', '--mute-audio'],
})
const errors = []
async function phone() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
async function open(page, target = '') {
  await page.goto(base + target)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
}
async function art(page, selector) {
  await page.waitForFunction((query) => {
    const cards = [...document.querySelectorAll(query)]
    return cards.length && cards.every((i) => i.complete && i.naturalWidth > 0 && i.alt === '')
  }, selector)
}
try {
  const p = await phone()
  await open(p)
  const journal = async () => {
    await p.keyboard.press('j')
    await p.waitForSelector('#filter')
    assert.equal(await p.locator('#filter').inputValue(), '')
    assert.equal(await p.locator('.journal .listing').count(), 61)
    assert.equal(await p.locator('.room-tab img').count(), 20)
  }
  await journal()
  await art(p, '.journal > section:nth-child(-n+3) img')
  const downloaded = await p.evaluate(
    () =>
      performance.getEntriesByType('resource').filter((r) => r.name.includes('/materials/rooms/'))
        .length,
  )
  assert.ok(downloaded < 20, 'initial journal should not retrieve all covers')
  await p.fill('#filter', 'Crown & Ash')
  assert.equal(await p.locator('.listing').count(), 1)
  await p.keyboard.press('Escape')
  await journal()
  await p.fill('#filter', 'The Mint')
  await art(p, '.journal img[src$="/mint.webp"]')
  await p.locator('#filter').press('Tab')
  assert.ok(await p.locator('#whichSeason').evaluate((el) => el === document.activeElement))
  await p.locator('[data-collection="visits"]').click()
  await art(p, '.route-cover img')
  await p.locator('[data-collection="tables"]').click()
  assert.equal(await p.locator('.journal .listing').count(), 61)
  const scroll = await p.locator('.journal').evaluate(async (list) => {
    const rooms = [...list.children]
    const shown = new Set()
    const missed = new Set()
    for (let i = 0; i < 60; i++) {
      const frame = list.getBoundingClientRect()
      for (const section of rooms) {
        const card = section.getBoundingClientRect()
        if (card.y + 65 <= frame.y || card.y >= frame.bottom) continue
        const img = section.querySelector('img')
        shown.add(img.src)
        if (!img.complete || !img.naturalWidth) missed.add(img.src)
      }
      if (list.scrollTop + list.clientHeight >= list.scrollHeight - 1) break
      list.scrollTop += 130
      await new Promise((r) => setTimeout(r, 120))
    }
    return { shown: shown.size, missed: [...missed] }
  })
  assert.deepEqual(scroll, { shown: 20, missed: [] })
  console.log('Cold journal', downloaded, 'covers, scroll', scroll)
  await p.close()

  // Simulate a host that still serves the original 416 px captures only.
  const g = await phone()
  let failed = 0
  await g.route(/\/materials\/rooms\/orangery-\d+\.webp$/, (r) => {
    failed++
    return r.abort()
  })
  await open(g, '#gardens')
  await g.keyboard.press('m')
  await g.waitForSelector('.floor')
  await art(g, '.floor img')
  assert.equal(await g.locator('.floor button').count(), 21)
  assert.equal(await g.locator('.floor [data-v=vault] img').count(), 0)
  assert.equal(await g.locator('.floor [aria-current=location]').getAttribute('data-v'), 'promenade')
  const entry = g.locator('.floor button[data-v=orangery]')
  assert.equal(failed, 1)
  assert.match(await entry.locator('img').evaluate((i) => i.currentSrc), /\/orangery\.webp$/)
  await entry.focus()
  await g.keyboard.press('Enter')
  await g.waitForSelector('#roomAccess [data-v=scale]')
  assert.deepEqual(errors, [])
  console.log('Full screen fallback, sealed gate and keyboard arrival passed')
} finally {
  await browser.close()
}
