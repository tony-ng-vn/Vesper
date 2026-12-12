import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const dir = process.env.SHOTS
const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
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
async function page(mobile) {
  const p = await browser.newPage({
    viewport: mobile ? { width: 393, height: 852 } : { width: 1366, height: 820 },
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(75000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  await p.goto(base)
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  return p
}
async function shot(p, name) {
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await p.screenshot({ path: dir + '/' + name + '.jpg', quality: 92, animations: 'disabled' })
}
try {
  const a = await page(false)
  await a.keyboard.press('e')
  await a.waitForSelector('.players')
  assert.match(await a.innerText('.players'), /2 players/)
  await shot(a, 'table')
  await a.click('[data-do="watch"]')
  await a.waitForFunction(() => document.querySelector('video')?.currentTime > 0.6)
  console.log(
    'Playing',
    await a.locator('video').evaluate((v) => [v.duration, v.videoWidth, v.videoHeight]),
  )
  await a.locator('video').evaluate((v) => {
    v.currentTime = 11
    v.pause()
  })
  await a.waitForFunction(() => !document.querySelector('video').seeking)
  await shot(a, 'film')
  await a.click('.vp-badge')
  await a.locator('.chapters nav button').last().click()
  await a.waitForFunction(() => document.querySelector('video').currentTime > 14)
  assert.equal(await a.locator('.chapters details:first-of-type p').count(), 3)
  await a.keyboard.press('Escape')
  await a.waitForSelector('video', { state: 'detached' })
  await a.click('[data-v="private"]')
  const code = await a.innerText('.code')
  const b = await page(true)
  // Select this test partner even when other guests are walking the house.
  await b.click('#profile')
  const nickname = 'Iris ' + Math.random().toString(36).slice(2, 9)
  await b.fill('#nickname input', nickname)
  await b.click('#nickname button')
  const invite = a.getByRole('button', { name: 'Invite ' + nickname, exact: true })
  await invite.waitFor()
  await shot(a, 'lobby')
  await invite.click()
  await b.waitForSelector('[data-do="accept"]')
  await shot(b, 'invite')
  await b.click('[data-do="decline"]')
  await b.waitForSelector('#inbox[hidden]', { state: 'attached' })
  await b.goto(base + '/#join=' + code)
  await b.waitForSelector('[data-do="acceptLink"]')
  await b.click('[data-do="declineLink"]')
  await b.waitForTimeout(1500)
  await invite.click()
  await b.click('[data-do="accept"]')
  for (const p of [a, b]) await p.waitForSelector('.hand button.card')
  await b.click('[data-do="rules"]')
  await b.click('[data-do="watch"]')
  await b.waitForFunction(() => document.querySelector('video')?.currentTime > 0.3)
  await shot(b, 'mobile-video')
  await b.click('[data-do="stopFilm"]')
  await b.click('.rules [data-do="rules"]')
  await a.locator('.hand button.card').first().click()
  await b.locator('.hand button.card').last().click()
  await a.waitForSelector('.reveal')
  assert.deepEqual(errors, [])
  console.log('Passed playback, invitation, refusal, invitation link, acceptance and a real round.')
} finally {
  await browser.close()
}
