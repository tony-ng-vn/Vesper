import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
try {
  const p = await b.newPage()
  const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
  await p.goto(base + '/lessons/')
  const levels = await p.evaluate(async () => {
    const { houseAudio } = await import('/acoustics.js')
    const result = {}
    for (const kind of [
      'brass',
      'bell',
      'die',
      'tile',
      'promenade',
      'mint',
      'horology',
      'orangery',
      'mute',
    ]) {
      const c = new OfflineAudioContext(2, 44100, 44100)
      const house = houseAudio(c)
      if (kind === 'mute') {
        house.setEnabled(false)
        house.update('promenade', { x: 5, z: 69, yaw: 3 }, true)
        house.impact('brass')
      } else if (['brass', 'bell', 'die', 'tile'].includes(kind)) house.impact(kind)
      else house.update(kind, { x: 5, z: 69, yaw: 0 }, true)
      const buffer = await c.startRendering()
      const left = buffer.getChannelData(0),
        right = buffer.getChannelData(1)
      result[kind] = {
        peak: Math.max(...left.map(Math.abs)),
        difference: left.reduce((sum, v, i) => sum + Math.abs(v - right[i]), 0) / left.length,
      }
    }
    return result
  })
  console.table(levels)
  for (const [kind, { peak }] of Object.entries(levels)) {
    if (kind === 'mute') assert.equal(peak, 0)
    else assert.ok(peak > 0.001 && peak < 0.95, kind)
  }
  assert.ok(levels.promenade.difference > 0.0001)
  // Exercise the request path as well as the no-fetch first-frame output.
  const requests = []
  await p.route('**/materials/audio/*.mp3', async (r) => {
    const name = r.request().url().split('/').pop()
    requests.push(name)
    if (name === 'objects-short.mp3') await r.abort('failed')
    else if (name.startsWith('spaces-')) await r.fulfill({ status: 503, body: 'Unavailable' })
    else await r.fulfill({ contentType: 'audio/mpeg', body: 'corrupt audio' })
  })
  const damaged = await p.evaluate(async () => {
    const { houseAudio } = await import('/acoustics.js')
    const c = new OfflineAudioContext(2, 44100, 44100)
    const h = houseAudio(c, { music: 64, muted: true })
    const asleep = await h.prepare()
    h.setEnabled(true)
    const attempts = await Promise.all([h.prepare(), h.prepare()])
    h.update('arena', { x: 0, z: 3, yaw: 0 }, true)
    h.impact('card')
    const output = await c.startRendering()
    return { asleep, attempts, peak: Math.max(...output.getChannelData(0).map(Math.abs)) }
  })
  assert.deepEqual(damaged.asleep, [])
  assert.deepEqual(requests.sort(), [
    'ivory.mp3',
    'objects-short.mp3',
    'spaces-air.mp3',
    'spaces-forge.mp3',
    'spaces-hall.mp3',
    'spaces-water.mp3',
    'spaces-wind.mp3',
  ])
  assert.ok(damaged.attempts.flat().every((v) => v === false))
  assert.ok(damaged.peak > 0.02 && damaged.peak < 0.9)
  console.log('Synthesis stayed active with a network error, unavailable stream and damaged MP3.')
} finally {
  await b.close()
}
