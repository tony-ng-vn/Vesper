// Walk to residents using the public Players menu in the non-WebGL room
// view. This exercises the same route and dialogue on a narrow screen.
import { chromium } from 'playwright-core'
import { residents, roomAt } from '../public/plan.js'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { join } from 'node:path'

const base = 'http://localhost:' + (process.env.PORT || 3000)
const dir = process.env.SHOTS || 'captures/cast-route'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  reducedMotion: 'reduce',
})
page.setDefaultTimeout(90000)
const errors = []
const voices = new Set()
page.on('request', (request) => {
  const path = new URL(request.url()).pathname
  if (path.startsWith('/materials/voices/')) voices.add(path)
})
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-480))
})
async function people() {
  await page.locator('#nav [data-do="social"]').click()
  await page.locator('#modal [data-do="cast"]').click()
  await page.waitForFunction((n) => {
    const imgs = [...document.querySelectorAll('[data-do="findResident"] img')]
    return imgs.length === n && imgs.every((img) => img.complete && img.naturalWidth === 384)
  }, residents.length)
}
try {
  await page.goto(base)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  const order = [0, 1, 2, 4, 5, 7, 3, 6, 10, 9, 11, 8]
  assert.equal(new Set(order).size, residents.length)
  for (const i of order) {
    const r = residents[i]
    await people()
    if (i === 0) await page.screenshot({ path: join(dir, 'residents.png') })
    const tile = page.locator('[data-do="findResident"][data-v="' + r.id + '"]')
    assert.match(await tile.textContent(), new RegExp(r.name))
    await tile.click()
    const dialog = page.locator('#modal .conversation')
    await dialog.waitFor({ state: 'visible' })
    await page.waitForFunction(
      () => document.querySelector('.resident-portrait img')?.naturalWidth === 384,
    )
    assert.equal(await dialog.locator('h2').textContent(), r.name)
    assert.ok((await dialog.textContent()).includes(r.hint))
    assert.equal(await page.locator('#room').textContent(), roomAt(r.x, r.z).name)
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    const clip = '/materials/voices/' + r.id + '.mp3'
    assert.ok(!voices.has(clip), 'Voice must load only on request')
    const read = dialog.locator('.resident-listen')
    await read.click()
    await dialog.getByText(r.name + ' is speaking.', { exact: true }).waitFor({ state: 'attached' })
    assert.ok(voices.has(clip))
    await read.click()
    assert.equal(await dialog.getByRole('status').textContent(), 'Voice stopped.')
    await page.screenshot({ path: join(dir, r.name + '.png') })
    if (i === 0) {
      await dialog.locator('[data-do="partner"]').click()
      await people()
      await page
        .locator('[data-do="findResident"][data-v="' + r.id + '"].partner')
        .waitFor({ state: 'visible' })
    }
    await page.keyboard.press('Escape')
    await page.locator('#modal').waitFor({ state: 'hidden' })
    console.log(r.name, roomAt(r.x, r.z).name)
  }
  assert.deepEqual(errors, [])
} catch (error) {
  await page.screenshot({ path: join(dir, 'failed.png') })
  console.error(errors)
  throw error
} finally {
  await browser.close()
}
