import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
let errors = []
let p = await b.newPage({ viewport: { width: 940, height: 650 }, reducedMotion: 'reduce' })
p.setDefaultTimeout(120000)
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
const capture = async (id) => {
  if (process.env.SHOTS)
    await p.screenshot({
      path: process.env.SHOTS + '/' + id + '.jpg',
      animations: 'disabled',
      quality: 90,
    })
}
try {
  await p.goto('http://localhost:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await p.keyboard.down('w')
  await p.waitForFunction(async () => (await import('/world.js')).me.z < 6.5)
  await p.keyboard.up('w')
  await p.mouse.move(490, 300)
  await p.mouse.down()
  await p.mouse.move(450, 302, { steps: 2 })
  await p.mouse.up()
  await p.waitForFunction(async () => Math.abs((await import('/world.js')).me.yaw) > 0.03)
  await p.keyboard.press('m')
  await p.click('.floor [data-v="vault"]')
  await p.waitForSelector('#unlock')
  console.log('Reached seal on foot')
  await capture('lock')
  await p.fill('#unlock input', '739')
  await p.click('#unlock button')
  await p.waitForSelector('#hud:visible')
  await capture('undercroft')
  await p.keyboard.press('j')
  await p.fill('#filter', 'Eclipse')
  await p.click('summary')
  await p.click('.journal [data-do="sit"][data-v="eclipse"]')
  await p.waitForSelector('[data-v="practice"]')
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => document.querySelector('#room').textContent === 'The Reliquary')
  await capture('vault')
  console.log('Entered the Reliquary')
  await p.keyboard.press('e')
  await p.click('[data-v="practice"]')
  await p.waitForSelector('.grid.lights .cell')
  await capture('eclipse')
  // Compute the move set using only the nine visible lamps.
  const board = await p.locator('.grid .cell').allTextContents()
  const moves = Array.from({ length: 512 }, (_, k) => k).find((mask) =>
    board.every((v, i) => {
      let light = Number(v === '☀')
      for (let j = 0; j < 9; j++) {
        const d = Math.abs((i % 3) - (j % 3)) + Math.abs(Math.floor(i / 3) - Math.floor(j / 3))
        if (d <= 1 && mask & (1 << j)) light = 1 - light
      }
      return !light
    }),
  )
  assert.ok(moves)
  for (let k = 0; k < 9; k++)
    if (moves & (1 << k)) {
      const before = await p.locator('.grid .cell').allTextContents()
      await p.click('.cell[data-v="' + k + '"]')
      await p.waitForFunction(
        (prev) =>
          [...document.querySelectorAll('.grid .cell')].some((e, j) => e.textContent !== prev[j]),
        before,
      )
    }
  await p.getByText('Solved', { exact: true }).waitFor()
  console.log('Eclipse solved from the visible board')
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
