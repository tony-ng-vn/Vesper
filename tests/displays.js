// An intentional room view must not allocate WebGL. A later upgrade has
// to preserve a real occupied chair, even through a second round trip.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const root = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const dir = process.env.SHOTS
if (dir) mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const failures = []
const forbidden =
  /^\/(?:lib\/three\.|(?:world|furnish|palace|cast|hands|art|probes)\.js|materials\/(?:[^/]+\.(?:bin|vst|ao)$|bounce\/))/
async function boot(available) {
  const page = await browser.newPage({ viewport: { width: 864, height: 568 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(180000)
  page.on('pageerror', (e) => failures.push(e.message))
  const files = []
  page.on('request', (r) => {
    const file = new URL(r.url()).pathname
    if (forbidden.test(file)) files.push(file)
  })
  await page.addInitScript((gl) => {
    localStorage.vesperPrefs = JSON.stringify({ quality: gl ? 'rooms' : 'auto', travel: 'direct' })
    window.contexts = 0
    const context = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type.startsWith('webgl')) {
        window.contexts++
        if (!gl) return null
      }
      return context.call(this, type, ...args)
    }
  }, available)
  await page.goto(root)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.waitForSelector('#roomAccess button[data-v=crown]')
  return { page, files }
}
async function seat(page) {
  await page.keyboard.press('g')
  await page.click('[data-do=seating]')
  await page.locator('[data-do=place][data-v^="crown-"]:enabled').first().click()
  await page.waitForSelector('#roomAccess .rested [data-do=rise]')
  const spot = await anchor(page)
  assert.match(spot.id, /^crown-/)
  return spot
}
function anchor(page) {
  return page.evaluate(async () => {
    const { me, seated } = await import('/navigation.js')
    return { id: seated()?.id, x: me.x, z: me.z }
  })
}
async function quality(page, value) {
  await page.click('#tools [data-do=settings]')
  await page.selectOption('#quality', value)
  await page.keyboard.press('Escape')
  if (value === 'rooms') await page.waitForSelector('#roomAccess .rested [data-do=rise]')
  else
    await page.waitForFunction(() => {
      const canvas = document.getElementById('view')
      return !canvas.hidden && canvas.width > 320 && !document.body.classList.contains('still')
    })
}
async function capture(page, name) {
  if (dir)
    await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 92, animations: 'disabled' })
}
try {
  const flat = await boot(false)
  await seat(flat.page)
  assert.equal(await flat.page.evaluate(() => window.contexts), 1)
  assert.deepEqual(flat.files, [])
  await flat.page.close()
  const { page, files } = await boot(true)
  const spot = await seat(page)
  assert.equal(await page.evaluate(() => window.contexts), 0)
  assert.deepEqual(files, [])
  await capture(page, 'room')
  console.log('No renderer requests before the upgrade. Occupied seat', spot)
  await quality(page, 'speed')
  assert.deepEqual(await anchor(page), spot)
  assert.ok(files.includes('/world.js') && files.includes('/lib/three.module.min.js'))
  assert.ok(
    await page.evaluate(async () => {
      const view = await import('/world.js'),
        movement = await import('/navigation.js')
      return view.me === movement.me && view.seated() === movement.seated()
    }),
  )
  const contexts = await page.evaluate(() => window.contexts)
  await capture(page, 'seated')
  await quality(page, 'rooms')
  assert.deepEqual(await anchor(page), spot)
  await quality(page, 'speed')
  assert.deepEqual(await anchor(page), spot)
  assert.equal(await page.evaluate(() => window.contexts), contexts)
  assert.equal(files.filter((f) => f === '/world.js').length, 1)
  await quality(page, 'rooms')
  await page.click('#roomAccess .rested [data-do=rise]')
  await page.waitForSelector('#roomAccess .rested', { state: 'detached' })
  assert.deepEqual(await anchor(page), { ...spot, id: undefined })
  assert.deepEqual(failures, [])
  console.log('WebGL and room view handed the same camera and seat back twice.')
} finally {
  await browser.close()
}
