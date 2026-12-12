// Open the generated inspection room from memory and deny external requests.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { residents } from '../public/plan.js'
const html = readFileSync(process.argv[2] || 'docs/Cast.html', 'utf8')
const shots = process.env.SHOTS || 'captures/wardrobe'
mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 1370, height: 850 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(90000)
  const problems = []
  await page.route(/^https?:/, (route) => {
    problems.push(route.request().url())
    return route.abort()
  })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text().slice(-220))
  })
  await page.setContent(html)
  await page.waitForFunction(() => document.querySelector('#status').hidden)
  await page.waitForFunction(() => document.querySelector('#surface').width > 320)
  const shot = async (name) => {
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
    })
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    await page.screenshot({ path: join(shots, name + '.png'), fullPage: true })
  }
  const mask = page.locator('#zoom')
  const hold = page.locator('#hold')
  assert.equal(await hold.getAttribute('aria-label'), 'Resume motion')
  await shot('resident')
  for (const r of residents) {
    await page.getByRole('button', { name: r.name, exact: true }).click()
    assert.equal(await page.locator('h1').textContent(), r.name)
    assert.ok(!(await page.locator('details').evaluate((node) => node.open)))
    assert.ok((await page.locator('blockquote').textContent()).includes(r.hint))
  }
  await page.getByRole('button', { name: 'Silas', exact: true }).click()
  await mask.click()
  await page.locator('summary').click()
  await shot('mask')
  await mask.click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Iris', exact: true }).click()
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  assert.equal(await hold.getAttribute('aria-label'), 'Pause motion')
  await page.locator('#surface').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  assert.equal(await hold.getAttribute('aria-label'), 'Resume motion')
  await shot('mobile')
  await page.setViewportSize({ width: 320, height: 568 })
  await page.getByRole('button', { name: 'Greet', exact: true }).click()
  await page.locator('#next').click()
  assert.equal(await page.locator('h1').textContent(), 'Juno')
  await shot('compact')
  assert.deepEqual(problems, [])
  console.log('Inspected 12 residents, mask, motion controls and 3 screen sizes offline.')
} finally {
  await browser.close()
}
