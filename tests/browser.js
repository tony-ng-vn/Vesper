import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const p = await b.newPage({ viewport: { width: 1240, height: 780 } })
p.setDefaultTimeout(90000)
const errors = []
p.on('pageerror', (e) => {
  console.log(e)
  errors.push(e.message)
})
p.on('console', (m) => console.log(m.text().slice(0, 500)))
let t = Date.now()
const log = (x) => console.log((Date.now() - t) / 1000, x)
const shot = async (id) => {
  if (process.env.SHOTS)
    await p.screenshot({
      path: process.env.SHOTS + '/' + id + '.jpg',
      quality: 94,
      animations: 'disabled',
    })
}
const click = async (s) => p.locator(s).first().click()
try {
  await p.goto('http://localhost:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  log('ready')
  await shot('entry')
  await p.keyboard.press('e')
  await p.waitForSelector('[data-v="practice"]')
  log('seated')
  await shot('seat')
  await click('[data-v="practice"]')
  await p.waitForSelector('.hand .card')
  log('playing')
  await shot('match')
  for (let i = 0; i < 7; i++) {
    await click('.hand button.card')
    log('move ' + i)
  }
  await p.waitForSelector('[data-do="dismiss"]')
  await shot('result')
  await click('[data-do="dismiss"]')
  await p.waitForSelector('#hud:visible')
  log('result dismissed')
  await p.keyboard.press('m')
  await shot('map')
  await click('[data-v="library"]')
  await p.waitForFunction(
    () =>
      document.querySelector('#room').textContent === 'The Library' &&
      !document.querySelector('#focus')?.innerText.includes('Stop walking'),
  )
  log('in Library')
  await shot('library')
  await p.keyboard.press('j')
  await p.locator('#filter').fill('Knight')
  await click('summary')
  await click('.journal [data-do="sit"][data-v="tour"]')
  await click('[data-v="practice"]')
  for (let k of [
    0, 7, 4, 13, 24, 17, 20, 11, 2, 9, 18, 21, 10, 1, 8, 19, 22, 15, 6, 3, 14, 23, 16, 5, 12,
  ])
    await click('.cell[data-v="' + k + '"]')
  await p.getByText('Solved', { exact: true }).waitFor()
  log('solo win')
  await click('[data-do="dismiss"]')
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
