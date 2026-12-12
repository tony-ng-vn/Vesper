// The camera uses the live rig, the same clothing ID as other visitors
// receive, and a real JPEG downloaded from this unmodified guest profile.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
const dir = process.env.SHOTS || 'captures/wardrobe'
mkdirSync(dir, { recursive: true })
const flat = !!process.env.ROOMS
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    ...(flat ? ['--disable-webgl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  ],
})
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
p.setDefaultTimeout(65000)
const errors = [],
  shots = []
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-260))
})
async function shot(id) {
  await p.evaluate(async () => {
    await document.fonts.ready
    for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame)
  })
  await p.screenshot({ path: dir + '/' + id + '.jpg', quality: 95 })
  console.log(id)
  shots.push(id)
}
const click = (id) =>
  p
    .locator('[data-do="' + id + '"]:visible')
    .first()
    .click()
const ready = () => p.waitForSelector('#loading[hidden]', { state: 'attached' })
try {
  await p.goto(process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000))
  await ready()
  await click('profile')
  await click('wardrobe')
  await p.waitForFunction(
    () =>
      document.querySelectorAll('.guest-styles img').length === 8 &&
      [...document.querySelectorAll('.guest-styles img')].every((e) => e.naturalWidth === 384),
  )
  await shot('room')
  await p.click('[data-do=wear][data-v="6"]')
  await p.waitForSelector('[data-do=wear][data-v="6"][aria-pressed=true]')
  if (!flat) {
    await click('pose')
    await shot('far')
    await click('lens')
    await shot('near')
    const download = p.waitForEvent('download')
    await click('savePortrait')
    const file = await download
    assert.match(file.suggestedFilename(), /^Vesper - Grand Arena/)
    await file.saveAs(dir + '/self.jpg')
    assert.ok(readFileSync(dir + '/self.jpg').length > 16000)
    await click('turnPortrait')
    await shot('turn')
    await click('poseWave')
    await p.waitForSelector('#toast:text("You wave")')
    await p.keyboard.press('Escape')
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await p.reload()
  await ready()
  await click('profile')
  await click('wardrobe')
  await p.waitForSelector('[data-do=wear][data-v="6"][aria-pressed=true]')
  await shot('phone')
  if (!flat) {
    await click('pose')
    await shot('portrait-phone')
    await p.keyboard.press('Escape')
    await p.waitForSelector('#nav')
  }
  assert.deepEqual(errors, [])
} finally {
  writeFileSync(dir + '/result.json', JSON.stringify({ shots, errors }, null, 2))
  await b.close()
}
