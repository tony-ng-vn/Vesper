// Optional one-minute real-time rehearsal. The output meter runs in a blank
// gallery tab and a zero-gain sink keeps the testing machine silent.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base + '/lessons/')
  await page.locator('input[type=search]').click()
  const result = await page.evaluate(async () => {
    const { houseAudio } = await import('/acoustics.js')
    const { room } = await import('/plan.js')
    const c = new AudioContext({ sampleRate: 48000 })
    await c.resume()
    try {
      const meter = c.createAnalyser()
      const sink = c.createGain()
      sink.gain.value = 0
      meter.connect(sink).connect(c.destination)
      const original = c.createWaveShaper.bind(c)
      c.createWaveShaper = () => {
        const shaper = original()
        const connect = shaper.connect.bind(shaper)
        shaper.connect = (out) => connect(out === c.destination ? meter : out)
        return shaper
      }
      const m = houseAudio(c, { music: 0, effects: 0, ambience: 0 })
      m.update('orangery', room('orangery'), true)
      const before = performance.now()
      if (!m.recital(true)) throw Error('Cannot start the organ')
      const onset = performance.now() - before
      const start = c.currentTime
      const peak = new Array(61).fill(0)
      const mono = new Float32Array(meter.fftSize)
      let expired = false
      // Let the audio scheduler run without game frames. The recital should
      // keep playing during a graphics stall and stop on its own.
      while (c.currentTime - start < 61) {
        await new Promise((done) => setTimeout(done, 93))
        const t = c.currentTime - start
        meter.getFloatTimeDomainData(mono)
        const i = Math.min(60, Math.floor(t))
        peak[i] = Math.max(
          peak[i],
          mono.reduce((a, b) => Math.max(a, Math.abs(b)), 0),
        )
        if (t >= 60.2) expired = !m.recital()
        if (performance.now() - before > 80000) throw Error('Audio clock stalled')
      }
      const again = performance.now()
      if (!m.recital(true)) throw Error('Cannot repeat the organ')
      const repeat = performance.now() - again
      await new Promise((done) => setTimeout(done, 650))
      meter.getFloatTimeDomainData(mono)
      const replay = mono.some((v) => Math.abs(v) > 0.003)
      m.setEnabled(false)
      await new Promise((done) => setTimeout(done, 320))
      meter.getFloatTimeDomainData(mono)
      const silent = mono.every((v) => v === 0)
      return { onset, repeat, expired, peak, replay, silent }
    } finally {
      await c.close()
    }
  })
  console.log(result)
  assert.deepEqual(errors, [])
  assert.ok(result.expired && result.replay && result.silent)
  assert.ok(result.peak.slice(0, 58).every((v) => v > 0.004 && v < 0.6))
  assert.ok(result.peak[60] < 0.0001)
} finally {
  await browser.close()
}
