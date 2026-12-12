import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 900 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.setContent(readFileSync('docs/House.html', 'utf8'))
  assert.equal(await p.locator('.rooms button').count(), 21)
  const count = await p.locator('main img').evaluateAll(async (list) => {
    for (const item of list) {
      item.loading = 'eager'
      await item.decode()
    }
    return list.length
  })
  const hero = p.locator('.hero').first()
  await hero.click()
  const photo = p.locator('dialog img')
  for (const title of [
    'The south approach',
    'Beneath the nave',
    'The suspended clock',
    'The lantern',
  ]) {
    if (title !== 'The south approach') await p.keyboard.press('ArrowRight')
    assert.equal(await photo.getAttribute('alt'), title)
    const pixels = await photo.evaluate(async (el) => {
      await el.decode()
      return [el.naturalWidth, el.naturalHeight]
    })
    assert.deepEqual(pixels, [3840, 2160])
  }
  await photo.click()
  assert.ok(await p.locator('dialog.zoom').count())
  await p.keyboard.press('ArrowLeft')
  assert.equal(await photo.getAttribute('alt'), 'The suspended clock')
  assert.equal(await p.locator('dialog.zoom').count(), 0)
  await p.keyboard.press('Escape')
  const range = p.locator('input[type=range]').first()
  await range.focus()
  await range.press('ArrowRight')
  assert.equal(await range.inputValue(), '39')
  for (const width of [1366, 390, 320]) {
    await p.setViewportSize({ width, height: 800 })
    assert.equal(await p.evaluate(() => document.body.scrollWidth), width)
  }
  assert.deepEqual(errors, [])
  console.log(count, 'images decoded, 21 rooms, responsive layout, comparison and full-screen view OK')
} finally {
  await b.close()
}
