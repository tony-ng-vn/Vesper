import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const dir = process.env.SHOTS || 'captures'
mkdirSync(dir, { recursive: true })
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
let p = await b.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
p.setDefaultTimeout(90000)
const errors = []
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e)
})
p.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text())
    console.log(m.text().slice(-900))
  }
})
await p.route('**/world.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()) +
      '\nwindow.sample=()=>({draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,buffer:renderer.domElement.width,heap:Math.round(performance.memory.usedJSHeapSize/1e6)})',
  })
})
const shot = async (id) => {
  await p.screenshot({ path: join(dir, id + '.jpg'), quality: 94, animations: 'disabled' })
  console.log(id, await p.evaluate(() => sample()))
}
async function move(x, z, yaw, pitch = 0) {
  await p.evaluate(
    async (a) => {
      const w = await import('/world.js')
      w.placeMe(...a)
      w.me.pitch = a[3]
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame)
      let attempts = 0
      while (sample().buffer < innerWidth - 1 && attempts++ < 180)
        await new Promise(requestAnimationFrame)
    },
    [x, z, yaw, pitch],
  )
}
const start = Date.now()
try {
  await p.goto('http://localhost:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  let ms = Date.now() - start
  console.log('entry ms', ms)
  await shot('arena')
  const metrics = await p.evaluate(async () => {
    let w = await import('/world.js')
    let frames = [],
      prev,
      first = sample(),
      flight
    const raf = () => new Promise(requestAnimationFrame)
    for (let i = 0; i < 23; i++) {
      w.me.yaw += 0.012
      let at = await raf()
      if (i >= 5) frames.push(Math.round(at - prev))
      prev = at
      flight = sample()
    }
    return {
      first,
      flight,
      frames,
      mean: Math.round(frames.reduce((a, x) => a + x, 0) / frames.length),
    }
  })
  console.log(JSON.stringify(metrics))
  writeFileSync(join(dir, 'metrics.json'), JSON.stringify({ ms, ...metrics }))
  await move(0, 7.32, 0, 0.039)
  if (process.env.SHORT) process.exitCode = 0
  else {
    const views = {
      bids: [-24, 31, 0, -0.1],
      garden: [-24, -17, 0.05, -0.13],
      sky: [48, -41, 0.12, 0.24],
      workshop: [-24, -41, 0.3, -0.13],
      scribe: [48, -17, 0.18, -0.05],
      sofa: [23, 5.6, Math.PI / 2, -0.18],
      lock: [0, -54, 0, -0.15],
      stairs: [0, -35.55, 0, -0.16],
      home: [21, -1.5, 2.78, -0.12],
      kitchen: [48, 25, 3.06, -0.06],
      dorm: [48, 0, 0.58, -0.13],
      library: [-24, 7, 0, -0.08],
      prison: [0, -16, 0.28, -0.04],
      death: [24, -16, 0, -0.025],
      tunnel: [0, -38, 0, -0.23],
      exile: [24, -42, 0, -0.07],
      cards: [0, 32, 0.08, -0.025],
      council: [24, 33, 0.54, -0.1],
      actor: [-3.1, 1.76, 0.83, -0.25],
      table: [0, 3.5, 0, -0.32],
    }
    for (let [id, pos] of Object.entries(views)) {
      await move(...pos)
      if (id === 'table' || id === 'lock') {
        const caption = await p.locator('.marker.near').boundingBox()
        assert.ok(caption && caption.y + caption.height < 195, id + ' caption overlaps prop')
      }
      await shot(id)
    }
    await p.keyboard.press('h')
    await p.waitForSelector('body.clean', { state: 'attached' })
    assert.equal(await p.locator('#hud').isVisible(), false)
    await p.keyboard.press('h')
    await p.click('[data-do="settings"]')
    await p.selectOption('#sensitivity', 'slow')
    await p.selectOption('#quality', 'fine')
    await p.keyboard.press('Escape')
    await p.click('[data-do="settings"]')
    assert.equal(await p.inputValue('#quality'), 'fine')
    assert.equal(await p.inputValue('#sensitivity'), 'slow')
    await p.selectOption('#quality', 'auto')
    await p.keyboard.press('Escape')
    await p.setViewportSize({ width: 393, height: 852 })
    await move(0, 7.32, 0, 0.039)
    await shot('mobile')
    await p.click('#focus button')
    await p.waitForSelector('[data-v="practice"]')
    await shot('mobile-seat')
    await p.click('[data-v="practice"]')
    await p.waitForSelector('.hand button')
    await shot('mobile-play')
    await p.setViewportSize({ width: 1280, height: 800 })
    await shot('cards-play')
    // A glyph can be centered in its grid track but still lie outside a card.
    const aligned = await p.locator('.hand button.card').evaluateAll(
      (cards) =>
        cards.length === 7 &&
        cards.every((card) => {
          const rect = card.getBoundingClientRect()
          return [...card.querySelectorAll('i,.single,.rank')].every((el) => {
            if (!el.getClientRects().length) return true
            const r = el.getBoundingClientRect()
            return (
              r.top >= rect.top - 1 &&
              r.left >= rect.left - 1 &&
              r.right <= rect.right + 1 &&
              r.bottom <= rect.bottom + 1
            )
          })
        }),
    )
    assert.equal(aligned, true)
    await p.click('.hand button.card')
    await p.waitForSelector('.reveal')
    await shot('second')
    assert.equal(await p.locator('.hand button.card').count(), 6)
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
