// The browser decodes and performs the actual house graph without rendering
// a 3D room. Optional PCM outputs let sound editors inspect the unmodified mix.
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
try {
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(base + '/lessons/')
  const report = await p.evaluate(
    async ({ record, sr }) => {
      const { houseAudio } = await import('/acoustics.js')
      const { room } = await import('/plan.js')
      const dry = { effects: 0, ambience: 0, music: 0 }
      const hall = { ...room('orangery'), yaw: 0 }
      const failures = []
      function check(ok, msg) {
        if (!ok) failures.push(msg)
      }
      function metrics(samples, from, to) {
        let peak = 0,
          l = 0,
          r = 0,
          sum = 0,
          delta = 0
        const [left, right] = samples
        const start = Math.floor(from * sr),
          end = Math.floor(to * sr)
        for (let n = start; n < end; n++) {
          const x = left[n],
            y = right[n]
          l += x * x
          r += y * y
          sum += x + y
          peak = Math.max(peak, Math.abs(x), Math.abs(y))
          if (n) delta = Math.max(delta, Math.abs(x - left[n - 1]), Math.abs(y - right[n - 1]))
        }
        const round = (v) => +v.toFixed(6)
        return {
          peak: round(peak),
          rms: round(Math.sqrt((l + r) / (2 * (end - start)))),
          dc: round(sum / (2 * (end - start))),
          ratio: l ? round(Math.sqrt(r / l)) : null,
          delta: round(delta),
        }
      }
      function pcm([l, r], seconds) {
        if (!record) return ''
        const data = new Int16Array(sr * seconds * 2)
        for (let i = 0; i < sr * seconds; i++) {
          data[2 * i] = Math.round(l[i] * 32767)
          data[2 * i + 1] = Math.round(r[i] * 32767)
        }
        const bytes = new Uint8Array(data.buffer)
        const pieces = []
        for (let i = 0; i < bytes.length; i += 24576)
          pieces.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))))
        return pieces.join('')
      }
      async function render(seconds, settings, times, frame, ready = false) {
        const c = new OfflineAudioContext(2, sr * seconds, sr)
        const m = houseAudio(c, settings)
        if (ready) check((await m.prepare()).every(Boolean), 'sound bank unavailable')
        frame(m, 0)
        for (const t of times)
          c.suspend(t).then(() => {
            try {
              frame(m, t)
            } catch (e) {
              failures.push(e.message)
            }
            return c.resume()
          })
        const data = await c.startRendering()
        const samples = [data.getChannelData(0), data.getChannelData(1)]
        return {
          measure: (from = 0, to = seconds) => metrics(samples, from, to),
          dump: (length = seconds) => pcm(samples, length),
        }
      }
      const names = [
        'sit',
        'rise',
        'wave',
        'nod',
        'bow',
        'clap',
        'toast',
        'serve',
        'sip',
        'eat',
        'returnCup',
      ]
      const stamps = names.map((n, i) => 2.5 * i)
      const generated = {}
      const take = await render(28, { ...dry, effects: 80 }, stamps.slice(1), (m, t) => {
        m.update('home', room('home'), true)
        const name = names[t / 2.5]
        const start = performance.now()
        check(m.social(name), 'cannot perform ' + name)
        generated[name] = +(performance.now() - start).toFixed(2)
        check(!m.social(name), 'duplicate ' + name)
      })
      const gestures = Object.fromEntries(
        names.map((n, i) => [n, take.measure(stamps[i], stamps[i] + 2.4)]),
      )
      const claps = [0.54, 0.92, 1.3, 1.68].map(
        (t) => take.measure(12.5 + t - 0.03, 12.5 + t + 0.045).peak,
      )
      const near = await render(8, { ...dry, effects: 80 }, [2, 4, 6], (m, t) => {
        m.update('arena', { x: 0, z: 0, yaw: 0 }, true)
        if (t === 6) {
          check(
            !m.social('clap', { x: 1, z: 1, motion: { id: 'clap', at: Date.now() - 3000 } }),
            'late gesture',
          )
          check(!m.social('nod', { x: 1, z: 1, room: 'vault' }), 'through wall')
          check(!m.social('clap', { x: 9, z: 0 }), 'too distant')
          check(!m.social('dance'), 'unknown')
          check(!m.social('eat', { x: NaN, z: 0 }), 'invalid')
          return
        }
        check(m.social('clap', { x: t === 0 ? -2 : t === 2 ? 2 : 6, z: 0, room: 'arena' }), 'peer')
      })
      const moving = await render(2, { ...dry, effects: 80 }, [0.69, 1.04], (m, t) => {
        if (t === 1.04) m.update('home', room('home'), true)
        else m.update('arena', { x: 0, z: 0, yaw: t ? Math.PI : 0 }, true)
        if (!t) m.social('clap', { x: 2, z: 0 })
      })
      const delayed = await render(1, { ...dry, effects: 80 }, [], (m) => {
        const clock = Date.now() + 30000
        m.update('arena', room('arena'), true, null, clock)
        check(m.social('clap', { x: 1, z: 0, motion: { id: 'clap', at: clock - 432 } }), 'delayed clap')
      })
      const footsteps = await render(
        3,
        { ...dry, ambience: 65 },
        [1, 2],
        (m, t) => {
          if (!t) m.update('arena', { x: 5, z: 5, yaw: 0 }, true)
          if (t < 2) {
            check(m.visitorStep(t === 0 ? 3 : 7, 5), 'visitor')
            check(!m.visitorStep(4, 5), 'coincident visitors')
          } else {
            check(!m.visitorStep(11, 5), 'distant visitor')
            m.setMix({ ambience: 0 })
            check(!m.visitorStep(4, 5), 'silent visitor')
          }
        },
        true,
      )
      const elapsed = performance.now()
      let onset
      const organ = await render(61, dry, [60.25], (m, t) => {
        m.update('orangery', hall, true)
        if (t) {
          check(!m.recital(), 'late ending')
          return
        }
        check(!m.recital(), 'uninvited music')
        const start = performance.now()
        check(m.recital(true), 'silent recital button')
        onset = performance.now() - start
        check(m.recital(true), 'double start')
      })
      const runtime = performance.now() - elapsed
      const power = Array.from({ length: 60 }, (_, i) => organ.measure(i, i + 1).rms)
      const turn = await render(6, dry, [2, 4], (m, t) => {
        if (t === 4) {
          m.update('promenade', room('promenade'), true)
          check(!m.recital(true), 'garden recital')
          return
        }
        m.update('orangery', { ...hall, yaw: t ? -Math.PI / 2 : Math.PI / 2 }, true)
        if (!t) m.recital(true)
      })
      const controls = await render(14, dry, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], (m, t) => {
        m.update('orangery', hall, true)
        if (!t) check(!m.recital(), 'play by default')
        if ([1, 4, 7, 10, 13].includes(t)) check(m.recital(true), 'play at ' + t)
        if (t === 2) check(!m.recital(false), 'stop')
        if (t === 5) {
          m.setEnabled(false)
          check(!m.recital(true), 'start while muted')
          check(!m.social('clap'), 'muted clap')
          check(!m.visitorStep(1, 48), 'muted steps')
        }
        if (t === 6) m.setEnabled(true)
        if (t === 8) m.setMix({ music: 82 })
        if (t === 9) m.setMix({ music: 0 })
        if (t === 11) {
          m.update('arena', room('arena'), true)
          m.update('orangery', hall, false, { play: true })
          check(!m.recital(true), 'music during game')
        }
      })
      const full = await render(
        9,
        { ...dry, music: 100 },
        [1, 2, 3, 4, 5, 6, 7, 8],
        (m, t) => {
          m.update('orangery', { x: 0, z: 39, yaw: 0 }, true)
          if (!t) m.recital(true)
          if (t === 5) m.recital(false)
        },
        true,
      )
      return {
        generated,
        sr,
        gestures,
        claps,
        failures,
        // Leave the preceding clap tail and output filter time to decay.
        peers: [...[0, 2, 4].map((t) => near.measure(t + 0.48, t + 1.81)), near.measure(6.97, 7.98)],
        moving: [moving.measure(0.49, 0.64), moving.measure(0.88, 1.02), moving.measure(1.26, 1.82)],
        delayed: delayed.measure(0, 0.172),
        visitors: [
          footsteps.measure(0.02, 0.25),
          footsteps.measure(1.02, 1.25),
          footsteps.measure(2.5, 3),
        ],
        timing: { runtime, onset },
        organ: organ.measure(),
        power,
        silence: organ.measure(60.45, 61),
        turn: [turn.measure(0.4, 1.95), turn.measure(2.48, 3.91), turn.measure(5.1, 6)],
        controls: Array.from({ length: 14 }, (_, i) => controls.measure(i + 0.68, i + 0.99)),
        full: [full.measure(1, 5), full.measure(6, 9)],
        performance: organ.dump(60),
        actions: take.dump(),
      }
    },
    { record: Boolean(process.env.PCM), sr: Number(process.env.SAMPLE_RATE) || 44100 },
  )
  for (const key of ['performance', 'actions']) {
    if (process.env.PCM)
      writeFileSync(process.env.PCM + '-' + key + '.pcm', Buffer.from(report[key], 'base64'))
    delete report[key]
  }
  if (process.env.REPORT) writeFileSync(process.env.REPORT, JSON.stringify(report, null, 2))
  console.table(report.gestures)
  console.log('Pipe scheduling and render, ms', report.timing)
  console.log('Full minute', report.organ)
  console.table(report.controls)
  assert.deepEqual(errors, [])
  assert.deepEqual(report.failures, [])
  for (const [kind, audio] of Object.entries(report.gestures)) {
    assert.ok(audio.rms > 0.0005 && audio.peak < 0.52, kind)
    assert.ok(Math.abs(audio.dc) < 0.0001)
  }
  assert.ok(report.claps.every((x) => x > 0.035))
  for (const pair of [report.peers, report.turn])
    assert.ok(
      (pair[0].ratio < 0.72 && pair[1].ratio > 1.4) || (pair[1].ratio < 0.72 && pair[0].ratio > 1.4),
    )
  assert.ok(report.peers[2].rms < report.peers[1].rms * 0.38)
  assert.equal(report.peers[3].peak, 0)
  assert.ok(report.delayed.peak > 0.028)
  assert.ok(report.moving[0].ratio > 1.5 && report.moving[1].ratio < 0.67)
  assert.ok(report.moving[2].peak < report.moving[1].peak * 0.2)
  assert.ok(report.visitors[0].ratio < 0.8 && report.visitors[1].ratio > 1.2)
  assert.equal(report.visitors[2].peak, 0)
  assert.ok(report.power.slice(0, 58).every((rms) => rms > 0.003 && rms < 0.24))
  assert.equal(report.silence.peak, 0)
  assert.ok(report.organ.rms > 0.013 && report.organ.peak < 0.85)
  assert.equal(report.turn[2].peak, 0)
  for (const [i, audio] of report.controls.entries()) {
    if ([1, 4, 7, 8, 10, 13].includes(i)) assert.ok(audio.peak > 0.01, 'audible at ' + i)
    else assert.equal(audio.peak, 0, 'silent at ' + i)
  }
  for (const audio of report.full) assert.ok(audio.peak < 0.88 && audio.rms > 0.002)
  console.log(
    '11 gestures, four clap contacts, room bounds, visitor footsteps, 60s recital and stopping behavior passed.',
  )
} finally {
  await browser.close()
}
