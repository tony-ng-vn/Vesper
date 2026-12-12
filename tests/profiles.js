import { chromium } from 'playwright-core'
import { readFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
const page = await b.newPage({ viewport: { width: 1240, height: 1030 } })
const problems = []
page.on('pageerror', (e) => problems.push(e.message))
page.on('request', (r) => {
  if (r.url().startsWith('http')) problems.push(r.url())
})
const folder = process.env.SHOTS
if (folder) mkdirSync(folder, { recursive: true })
try {
  await page.setContent(readFileSync('docs/Benchmarks.html', 'utf8'))
  for (const i of [0, 1, 2]) {
    await page.selectOption('#room', String(i))
    for (const id of ['walk', 'still']) {
      await page.click('#' + id)
      const sizes = await page.evaluate(async () =>
        Promise.all(
          [...document.images].map(async (img) => {
            await img.decode()
            return [img.naturalWidth, img.naturalHeight]
          }),
        ),
      )
      assert.deepEqual(sizes, Array(2).fill(id === 'walk' ? [644, 402] : [1088, 680]))
      assert.equal(await page.locator('#' + id).getAttribute('aria-pressed'), 'true')
      assert.match(await page.innerText('#meta'), /changed pixels/)
    }
  }
  await page.locator('#wipe').focus()
  await page.keyboard.press('End')
  assert.equal(await page.locator('#divider').evaluate((e) => e.style.left), '100%')
  await page.selectOption('#room', '0')
  await page.keyboard.press('Home')
  for (const [width, height] of [
    [1240, 1030],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      await document.fonts.ready
      window.scrollTo(0, 0)
    })
    assert.equal(await page.evaluate(() => document.body.scrollWidth > innerWidth), false)
    if (folder) await page.screenshot({ path: folder + '/profiles-' + width + '.jpg', quality: 94 })
  }
  assert.equal(await page.locator('#pair tbody tr').count(), 8)
  await page.locator('#pair summary').click()
  assert.equal(await page.locator('#pair details tbody tr:visible').count(), 4)
  assert.equal(await page.locator('#rooms tbody tr').count(), 21)
  assert.equal(await page.locator('#lab tbody tr').count(), 7)
  assert.deepEqual(problems, [])
  console.log(
    'Offline report · 12 full-size frames, three viewports, 21 rooms, seven variants including control and combined trial.',
  )
} finally {
  await b.close()
}
