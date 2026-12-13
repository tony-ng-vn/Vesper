// Same route in each checkout, including a turn and a return trip.
// Every timing comes from the presented house. No simulated frame delays.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { withHouse, chrome, repeat, output, save } from './local.mjs'

const width = Number(process.env.WIDTH || 960)
const height = Number(process.env.HEIGHT || 540)
const rooms = process.argv.slice(2)
if (!rooms.length) rooms.push('library', 'arena')
const report = []
for (let trial = 0; trial < repeat; trial++) {
  await withHouse(async ({ url, snapshot }) => {
    const browser = await chromium.launch({
      executablePath: chrome,
      args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    })
    try {
      const page = await browser.newPage({ viewport: { width, height } })
      page.setDefaultTimeout(240000)
      const failures = []
      page.on('pageerror', (e) => failures.push(e.message))
      await page.goto(url)
      await page.waitForSelector('#loading[hidden]', { state: 'attached' })
      await page.waitForSelector('#view:visible')
      // Subscribe once. Avoid CDP polling, screenshots and GPU readbacks on the timed walk.
      await page.evaluate(async () => {
        const { me, walkingTo } = await import('/navigation.js')
        const { room, roomAt, traversable } = await import('/plan.js')
        window.traceWalk = (id) => {
          const target = document.querySelector('[data-do="visit"][data-v="' + id + '"]')
          if (!target) throw Error('No visit button for ' + id)
          window.crossing = new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Error('No guide arrival at ' + id)), 220000)
            const done = (result) => {
              clearTimeout(timer)
              resolve(result)
            }
            target.addEventListener(
              'click',
              () => {
                const start = performance.now()
                let last = start,
                  dist = 0,
                  stride = 0,
                  turn = 0,
                  shots = 0
                let old = { ...me }
                const deltas = []
                const canvas = document.querySelector('#view')
                const expected = [canvas.width, canvas.height].join('×')
                function measure() {
                  const now = performance.now()
                  const dx = me.x - old.x,
                    dz = me.z - old.z
                  const d = Math.hypot(dx, dz)
                  if (!traversable(old, me, true)) return reject(Error('Crossed a wall'))
                  if (expected !== [canvas.width, canvas.height].join('×'))
                    return reject(Error('Buffer changed'))
                  stride = Math.max(d, stride)
                  dist += d
                  turn = Math.max(turn, Math.acos(Math.min(1, Math.cos(me.yaw - old.yaw))))
                  old = { ...me }
                  if (d) shots++
                  deltas.push(now - last)
                  last = now

                  if (walkingTo() || roomAt(me.x, me.z)?.id !== id)
                    return requestAnimationFrame(measure)
                  requestAnimationFrame(() => {
                    const sorted = deltas.slice().sort((a, b) => a - b)
                    done({
                      id,
                      room: room(id).name,
                      ms: Math.round(performance.now() - start),
                      steps: shots,
                      callbacks: deltas.length,
                      buffer: expected,
                      dist: +dist.toFixed(2),
                      maxStep: +stride.toFixed(2),
                      maxTurn: Math.round((turn * 180) / Math.PI),
                      p95: Math.round(sorted[Math.floor(sorted.length * 0.95)]),
                      x: me.x,
                      z: me.z,
                    })
                  })
                }
                requestAnimationFrame(measure)
              },
              { once: true, capture: true },
            )
          })
        }
      })
      for (const id of rooms) {
        await page.keyboard.press('m')
        const visit = page.locator('.floor [data-do="visit"][data-v="' + id + '"]')
        await visit.waitFor()
        await page.evaluate((id) => traceWalk(id), id)
        await visit.click()
        const row = await page.evaluate(() => window.crossing)
        // The standing point and HUD must agree, in the unmodified renderer.
        const label = await page.locator('#room').innerText()
        assert.ok(row.steps > 1)
        assert.equal(label.trim(), row.room)
        const result = { trial, label, ...row, relay: snapshot() }
        report.push(result)
        console.log(JSON.stringify(result))
        if (process.env.CAPTURE) {
          await mkdir(output, { recursive: true })
          await page.screenshot({ path: join(output, 'walk-' + trial + '-' + id + '.png') })
        }
      }
      assert.deepEqual(failures, [])
    } finally {
      await browser.close()
    }
  })
  await save('walk', report)
}
