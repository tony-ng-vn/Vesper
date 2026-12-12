// Render a clock crossing and an otherwise identical minute before it.
// Subtraction removes the room and its regular escapement from the meter.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl', '--mute-audio'],
})
try {
  const page = await browser.newPage()
  await page.goto(base + '/lessons/')
  const result = await page.evaluate(async () => {
    const { houseAudio } = await import('/acoustics.js')
    const { room } = await import('/plan.js')
    const sr = 24000
    const hour = 3600000
    const start = Date.UTC(2026, 10, 1, 6) // First 1 am in Chicago on the autumn clock change.
    const point = (id, x, z, yaw = 0) => ({ x: room(id).x + x, z: room(id).z + z, yaw })
    function setup(seconds) {
      const c = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr)
      const strikes = []
      const original = c.createBufferSource.bind(c)
      c.createBufferSource = () => {
        const node = original()
        const play = node.start.bind(node)
        node.start = (...args) => {
          if (args[2] === 1.209) strikes.push([args[0], node.playbackRate.value])
          play(...args)
        }
        return node
      }
      const m = houseAudio(c, { effects: 0, ambience: 65, music: 0 })
      function later(at, fn) {
        c.suspend(at).then(() => {
          fn()
          return c.resume()
        })
      }
      return { m, c, later, strikes }
    }
    async function meter(id, x, z, yaw) {
      const pos = point(id, x, z, yaw)
      async function take(offset) {
        const { m, c, later, strikes } = setup(3)
        if (!(await m.prepare(id)).every(Boolean)) throw Error('Bank unavailable')
        const at = (delta) => m.update(id, pos, true, null, start + offset + delta)
        at(-135)
        later(0.15, () => at(15))
        // A delayed network sample crosses backward, then forward again.
        later(0.28, () => at(-26))
        later(0.4, () => at(95))
        const out = await c.startRendering()
        return { out, strikes }
      }
      const a = await take(0)
      const b = await take(-60000)
      let peak = 0,
        tail = 0
      const sides = [0, 1].map((side) => {
        const x = a.out.getChannelData(side),
          y = b.out.getChannelData(side)
        let power = 0
        for (let n = 0; n < x.length; n++) {
          const delta = x[n] - y[n]
          peak = Math.max(peak, Math.abs(delta))
          power += delta * delta
          if (n > sr * 2.75) tail = Math.max(tail, Math.abs(delta))
        }
        return Math.sqrt(power / x.length)
      })
      return { id, peak, tail, balance: sides[1] / sides[0], strikes: a.strikes, control: b.strikes }
    }
    async function sequence() {
      const { m, c, later, strikes } = setup(3.6)
      if (!(await m.prepare()).every(Boolean)) throw Error('Bank unavailable')
      const step = (t, delta, id = 'arena', walk = true, match = null, before) => {
        const run = () => {
          before?.()
          m.update(id, point(id, 0, -7), walk, match, start + delta)
        }
        if (!t) run()
        else later(t, run)
      }
      step(0, 20) // Joined after first 1 am. No catch-up chime.
      step(0.1, hour - 85)
      step(0.2, hour + 15) // The second 1 am is a different physical hour.
      step(0.3, 2 * hour - 2000)
      step(0.4, 2 * hour + 12) // Large correction
      step(0.5, 3 * hour - 95)
      step(0.6, 3 * hour + 5, 'arena', false) // Modal
      step(0.7, 4 * hour - 95)
      step(0.8, 4 * hour + 5, 'arena', true, { play: true }) // At table
      step(0.9, 5 * hour - 95)
      step(1, 5 * hour + 5, 'scribe') // Arriving at a new clock
      step(1.1, 6 * hour - 95, 'horology')
      step(1.2, 6 * hour + 5, 'horology') // Silent game piece
      step(1.3, 7 * hour - 95)
      step(1.4, 7 * hour + 5, 'arena', true, null, () => m.setEnabled(false))
      step(1.5, 7 * hour + 105, 'arena', true, null, () => m.setEnabled(true))
      step(1.6, 8 * hour - 95)
      step(1.7, 8 * hour + 5, 'arena', true, null, () => m.setMix({ ambience: 0 }))
      step(1.8, 8 * hour + 105, 'arena', true, null, () => m.setMix({ ambience: 65 }))
      step(1.9, 9 * hour - 95, 'scribe')
      step(2, 9 * hour + 5, 'scribe')
      await c.startRendering()
      return strikes
    }
    const a = await meter('arena', -6, -8, 0)
    const b = await meter('arena', -6, -8, Math.PI)
    const d = await meter('scribe', -8, 6.21, 0)
    return { a, b, d, sequence: await sequence() }
  })
  console.log(JSON.stringify(result))
  for (const row of [result.a, result.b, result.d]) {
    assert.equal(row.strikes.length, 1)
    assert.deepEqual(row.control, [])
    assert.ok(row.peak > 0.005 && row.peak < 0.15)
    assert.ok(row.tail < 0.0001)
  }
  assert.ok(result.a.balance > 1.4 && result.b.balance < 0.7)
  assert.ok(result.d.balance < 0.7)
  assert.deepEqual(
    result.sequence.map((x) => x[1]),
    [0.5, 0.75],
  )
  assert.ok(Math.abs(result.sequence[0][0] - 0.208) < 0.012)
  assert.ok(Math.abs(result.sequence[1][0] - 2.008) < 0.012)
} finally {
  await browser.close()
}
