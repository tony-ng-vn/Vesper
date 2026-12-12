// Actual game graph, decoded samples and gesture synthesis. No WebGL,
// microphone, playback or hooks in the production sources.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl', '--mute-audio'],
})
try {
  const page = await browser.newPage()
  await page.goto(base + '/lessons/')
  const report = await page.evaluate(async () => {
    const { houseAudio } = await import('/acoustics.js')
    const { roomAt } = await import('/plan.js')
    const rate = 44100
    const db = (v) => Math.round(200 * Math.log10(Math.max(1e-8, v))) / 10
    // Compare the same take in stereo, folded to mono and through two
    // one-pole filters. The latter is a speech-band proxy, not a device.
    function measure(buffer, from = 0, to = buffer.duration) {
      let peak = 0,
        l = 0,
        r = 0,
        sum = 0,
        band = 0,
        low = 0,
        high = 0,
        count = 0
      const left = buffer.getChannelData(0),
        right = buffer.getChannelData(1)
      const a = 1 - Math.exp((-2 * Math.PI * 250) / rate)
      const b = 1 - Math.exp((-2 * Math.PI * 6000) / rate)
      for (let i = Math.floor(from * rate); i < Math.floor(to * rate); i++) {
        const x = left[i],
          y = right[i],
          mono = (x + y) * 0.5
        peak = Math.max(peak, Math.abs(x), Math.abs(y))
        l += x * x
        r += y * y
        sum += mono * mono
        low += a * (mono - low)
        high += b * (mono - low - high)
        band += high * high
        count++
      }
      return {
        peak: db(peak),
        stereo: db(Math.sqrt((l + r) / (count * 2))),
        mono: db(Math.sqrt(sum / count)),
        band: db(Math.sqrt(band / count)),
        pan: db(Math.sqrt(r / l)),
      }
    }
    async function take(label, seconds, control, samples = false) {
      const c = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate)
      const starts = []
      const source = c.createBufferSource.bind(c)
      c.createBufferSource = () => {
        const v = source()
        const play = v.start.bind(v)
        v.start = (...args) => {
          starts.push(Math.round(1000 * c.currentTime))
          play(...args)
        }
        return v
      }
      const air = samples === 'spaces'
      const m = houseAudio(c, { ambience: air ? 65 : 0, music: 0, effects: air ? 0 : 80 })
      if (samples && !(await m.prepare()).every(Boolean)) throw Error('Missing bank')
      const errors = []
      const at = (time, run) => {
        c.suspend(time).then(() => {
          try {
            run()
          } catch (e) {
            errors.push(e.message)
          } finally {
            c.resume()
          }
        })
      }
      const visit = (x, z, yaw = 0) => m.update(roomAt(x, z).id, { x, z, yaw }, true)
      control(m, at, visit)
      const buffer = await c.startRendering()
      if (errors.length) throw Error(errors.join(', '))
      return { ...measure(buffer), starts, buffer }
    }
    const scene = async (label, count, position) => {
      const { buffer, ...measurements } = await take(label, 2.2, (m, at, visit) => {
        visit(24, 6)
        for (let i = 0; i < count; i++) m.social('clap', { id: i, x: 24 + position(i), z: 6 })
      })
      return measurements
    }
    const one = await scene('one', 1, () => 0.1)
    const crowd = await scene('crowd', 100, () => 0.1)
    const burst = await scene('burst', 100, (i) => 7.91 - i * 0.079)
    const { me } = await import('/navigation.js')
    const { createHouseLife } = await import('/rituals.js')
    const network = await take('network', 2.2, (m, at, visit) => {
      me.x = 24
      me.z = 6
      visit(me.x, me.z)
      const stamp = Date.now()
      const guests = createHouseLife({
        self: () => ({ id: -1 }),
        now: () => stamp,
        audio: () => m,
      })
      const batch = Array.from({ length: 100 }, (_, id) => ({ id, x: 24 + (100 - id) * 0.075, z: 6 }))
      guests.peers(
        batch,
        batch.map((p) => ({ ...p, motion: { id: 'clap', at: stamp } })),
      )
    })
    delete network.buffer
    const side = await scene('side', 1, () => 2)
    const council = async (label, x) => {
      const { buffer, ...measurements } = await take(label, 2.2, (m, at, visit) => {
        visit(x, 24, Math.PI)
        m.social('clap', { x, z: 28, room: 'council' })
      })
      return measurements
    }
    const clear = await council('clear', 24)
    const screen = await council('screen', 30)
    const steps = async (label, count, interval, path) => {
      const clip = await take(
        label,
        count * interval + 0.48,
        (m, at, visit) => {
          visit(...path(0))
          for (let i = 1; i <= count; i++) at(i * interval, () => visit(...path(i)))
        },
        true,
      )
      return clip.starts
    }
    const door = await steps('door', 16, 0.23, (i) => [11.165 + 0.4175 * i, 0])
    const stair = await steps('stair', 18, 0.32, (i) => [0, -36 - 0.5 * i])
    const sprint = await steps('sprint', 25, 0.1, (i) => [0, 10 - 0.8 * i])
    const focus = async (label, duck) => {
      const { buffer } = await take(
        label,
        2.4,
        (m, at, visit) => {
          visit(24, 6)
          if (duck) m.speech(true)
          at(0.25, () => m.impact('brass'))
          if (duck) at(1, () => m.speech(false))
          at(1.65, () => m.impact('brass'))
        },
        true,
      )
      return [measure(buffer, 0.25, 0.9).stereo, measure(buffer, 1.65, 2.35).stereo]
    }
    // Oscillate at the actual door between Living Quarters and the
    // Bedchambers. Distinct room air, no clock or player footsteps.
    const crossing = await take(
      'crossing',
      4.2,
      (m, at, visit) => {
        visit(35.7, 0)
        for (let i = 0; i < 8; i++) at(0.7 + i * 0.4, () => visit(i % 2 ? 35.7 : 36.3, 0))
      },
      'spaces',
    )
    const threshold = {
      loops: crossing.starts.length,
      changes: Array.from({ length: 8 }, (_, i) => {
        const t = 0.7 + i * 0.4
        const first = measure(crossing.buffer, t - 0.15, t).stereo
        const next = measure(crossing.buffer, t, t + 0.15).stereo
        return Math.round((next - first) * 10) / 10
      }),
    }
    const speech = [await focus('normal', false), await focus('speech', true)]
    const control = []
    await take('controls', 1.6, (m, at, visit) => {
      visit(24, 6)
      m.setMix({ guests: 0, ambience: 65 })
      const remote = () => m.social('clap', { x: 25, z: 6, id: 2 })
      control.push(remote(), m.visitorStep(25, 6), m.social('wave'))
      m.setMix({ guests: 100 })
      control.push(remote(), m.visitorStep(25, 6))
      m.update('home', { x: 24, z: 6 }, false, { play: false })
      control.push(m.social('clap', { x: 25, z: 6, id: 3 }))
    })
    return {
      one,
      crowd,
      burst,
      network,
      side,
      clear,
      screen,
      door,
      stair,
      sprint,
      threshold,
      speech,
      control,
    }
  })
  console.log(JSON.stringify(report, null, 2))
  if (process.env.REPORT) writeFileSync(process.env.REPORT, JSON.stringify(report, null, 2))
  const {
    one,
    crowd,
    burst,
    network,
    side,
    clear,
    screen,
    door,
    stair,
    sprint,
    threshold,
    speech,
    control,
  } = report
  assert.equal(one.starts.length, 1)
  assert.equal(crowd.starts.length, 8)
  assert.ok(burst.starts.length >= 8 && burst.starts.length <= 10)
  assert.equal(network.starts.length, 8)
  assert.ok(Math.abs(network.band - one.band) < 6)
  assert.ok(one.stereo > -60 && crowd.peak < -5)
  assert.ok(Math.abs(crowd.stereo - one.stereo) < 6, 'applause stays in balance')
  assert.ok(Math.abs(crowd.band - one.band) < 6)
  assert.ok(Math.abs(side.mono - side.stereo) < 3 && side.pan > 3)
  assert.ok(screen.stereo < clear.stereo - 12 && screen.band < clear.band - 12)
  assert.equal(door.length, 8)
  assert.ok(door.every((time, i) => Math.abs(time - (i + 1) * 460) < 4))
  assert.equal(stair.length, 18)
  assert.ok(stair.every((time, i) => Math.abs(time - (i + 1) * 320) < 4))
  assert.ok(sprint.length >= 8 && sprint.length <= 10)
  assert.equal(threshold.loops, 3 + 8)
  assert.ok(threshold.changes.every((db) => Math.abs(db) < 5))
  assert.ok(speech[0][0] - speech[1][0] > 10)
  assert.ok(Math.abs(speech[0][1] - speech[1][1]) < 0.1)
  assert.deepEqual(control, [false, false, true, true, true, false])
} finally {
  await browser.close()
}
