// Exercise the same private match across a Vercel function connection renewal.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const url = process.env.GAME_URL
assert.ok(url, 'Set GAME_URL to a test deployment. This check creates two guests.')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    ...(process.env.ROOMS
      ? ['--disable-webgl']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
const errors = []
async function guest(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  let connections = 0
  page.setDefaultTimeout(40000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('websocket', () => connections++)
  await page.goto(url)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  return { page, connections: () => connections }
}
try {
  const host = await guest(1100, 730),
    partner = await guest(393, 852)
  const a = host.page,
    b = partner.page
  await a.keyboard.press('e')
  await a.click('[data-v="private"]')
  await b.click('[data-do="social"]')
  await b.fill('#join input', await a.locator('.code').textContent())
  await b.click('#join button')
  async function turn(n) {
    await b.locator('.hand button.card').first().click()
    await a.locator('.hand button.card').last().click()
    for (const page of [a, b]) {
      await page
        .getByText('Round ' + n + ' of 7', { exact: false })
        .waitFor({ state: 'attached', timeout: 15000 })
      await page.locator('.reveal').waitFor()
      assert.equal(await page.locator('.hand button.card:visible').count(), 8 - n)
    }
    console.log('Both guests in round', n)
  }
  await turn(2)
  // A live clock follows the guest into the journal, even across renewal.
  const wake = Date.now() + 61000
  await a.click('.royal-bar [data-do="close"]')
  await a.keyboard.press('j')
  await a.fill('#filter', 'Crown & Ash')
  await a.click('.listing summary')
  await a.click('.listing [data-do="watch"]')
  const running = () => document.querySelector('.filmhead p')?.textContent.includes('∶')
  await a.waitForFunction(running)
  const clock = a.locator('.filmhead p')
  const initial = await clock.innerText()
  await a.waitForTimeout(Math.max(0, wake - Date.now()))
  assert.ok(host.connections() >= 2 && partner.connections() >= 2)
  assert.notEqual(await clock.innerText(), initial)
  await a.click('.vp-close')
  await a.keyboard.press('Escape')
  await a.keyboard.press('e')
  await turn(3)
  // The result must replace both the rule sheet and its running lesson.
  await a.click('.royal-bar [data-do="rules"]')
  await a.click('.rules [data-do="watch"]')
  await a.waitForFunction(running)
  await b.click('[data-do="confirmResign"]')
  await b.click('[data-do="resign"]')
  await a.waitForSelector('.royal-result')
  assert.equal(await a.locator('dialog[open]').count(), 0)
  await a.click('[data-do="dismiss"]')
  await a.waitForSelector('#hud:visible')
  assert.deepEqual(errors, [])
  console.log('Private match survived reconnection and returned to the world')
} finally {
  await browser.close()
}
