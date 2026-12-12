// Render the real Web Audio graph against a short sequence of listener
// positions and table actions. This is a listening check, not a gameplay log.
import { chromium } from 'playwright-core'
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const file = process.argv[2] || 'Vesper-sound.mp3'
const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
try {
  const page = await browser.newPage()
  await page.goto(base + '/lessons/')
  const { pcm, levels, elapsed } = await page.evaluate(async () => {
    const { houseAudio } = await import('/acoustics.js')
    const seconds = 28,
      sr = 44100,
      steps = 8
    const c = new OfflineAudioContext(2, seconds * sr, sr)
    const mixer = houseAudio(c, { music: 62 })
    const media = await mixer.prepare()
    if (!media.every(Boolean)) throw Error('Cannot read compressed sound banks')
    const actions = new Map([
      [7, 'open'],
      [7.75, 'brass'],
      [8.75, 'brass'],
      [9.25, 'win'],
      [11.25, 'tile'],
      [12.25, 'die'],
      [13.5, 'tile'],
      [16.5, 'bell'],
      [17.75, 'bell'],
      [19.75, 'brass'],
      [20.5, 'brass'],
      [21.25, 'open'],
      [21.875, 'card'],
      [22.625, 'reveal'],
      [23.625, 'card'],
      [24.125, 'reveal'],
      [24.875, 'win'],
    ])
    function scene(t) {
      let place = 'promenade',
        pos = { x: 0, z: 80.8 - t * 4.5, yaw: Math.sin(t * 0.95) * 0.4 }
      let playing = false,
        round = 1,
        over = false
      if (t >= 4.625) place = 'orangery'
      if (t >= 7) {
        playing = true
        pos = { x: -4, z: 56.1, yaw: 0.39 }
        over = t >= 9.25
      }
      if (t >= 10.5) {
        place = 'library'
        pos = { x: -24, z: 6, yaw: 0 }
        over = false
      }
      if (t >= 14.5) {
        place = 'horology'
        pos = { x: -24, z: 55 - (t - 14.5) * 2.5, yaw: 0 }
        playing = t >= 16.5
      }
      if (t >= 18.875) {
        place = 'mint'
        pos = { x: 26, z: 47, yaw: 0.1 }
        playing = t >= 19.75
      }
      if (t >= 21.25) {
        place = 'arena'
        pos = { x: 0, z: 4, yaw: 0 }
        playing = true
        round = 6
        over = t >= 24.875
      }
      if (t < 25) mixer.update(place, pos, !playing, playing ? { round, over } : null)
      if (actions.has(t)) mixer.impact(actions.get(t))
      if (t >= 25 && t < 27.625) {
        // Fade the listening excerpt with the same controls as the guest.
        mixer.setMix({ music: 62 * (1 - (t - 25) / 2.5), ambience: 65 * (1 - (t - 25) / 2.5) })
      }
      if (t === 27.625) mixer.setEnabled(false)
    }
    const start = performance.now()
    scene(0)
    for (let i = 1; i < seconds * steps; i++) {
      const t = i / steps
      c.suspend(t).then(() => {
        scene(t)
        return c.resume()
      })
    }
    const buffer = await c.startRendering()
    const elapsed = performance.now() - start
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
    const interleaved = new Int16Array(buffer.length * 2)
    const levels = []
    for (let second = 0; second < seconds; second++) {
      let peak = 0,
        sum = 0
      for (let frame = second * sr; frame < (second + 1) * sr; frame++)
        for (let ch = 0; ch < 2; ch++) {
          const x = channels[ch][frame]
          interleaved[frame * 2 + ch] = Math.round(x * 32767)
          peak = Math.max(peak, Math.abs(x))
          sum += x * x
        }
      levels.push({ peak: +peak.toFixed(4), rms: +Math.sqrt(sum / (2 * sr)).toFixed(5) })
    }
    const bytes = new Uint8Array(interleaved.buffer)
    const chunks = []
    for (let offset = 0; offset < bytes.length; offset += 24576)
      chunks.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + 24576))))
    return { pcm: chunks.join(''), levels, elapsed }
  })
  console.table(levels)
  console.log('28 seconds of game audio rendered in', Math.round(elapsed), 'ms')
  assert.ok(levels.every((s) => s.peak > 0.0001 && s.peak < 0.94))
  const audio = Buffer.from(pcm, 'base64')
  assert.equal(audio.length, 28 * 44100 * 4)
  if (process.env.RAW) writeFileSync(process.env.RAW, audio)
  const done = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      's16le',
      '-ar',
      '44100',
      '-ac',
      '2',
      '-i',
      'pipe:0',
      '-c:a',
      'libmp3lame',
      '-q:a',
      '2',
      '-metadata',
      'title=At the door · A sound walk',
      '-metadata',
      'artist=Vesper',
      file,
    ],
    { input: audio },
  )
  if (done.status !== 0) throw Error(done.stderr?.toString() || done.error?.message)
} finally {
  await browser.close()
}
