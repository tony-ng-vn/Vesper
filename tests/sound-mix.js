// Numerical listening checks in Chromium. Render each input combination on
// the real game graph, using actual sample files. No production test hooks.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { catalog, start, view } from '../server/games.js'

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
  const positions = catalog().map(({ id }) => {
    const state = start(id)
    const first = view(state, 0)
    const active = first.play ? first : view(state, 1)
    assert.ok(active.actions.length, id)
    return active
  })
  const report = await page.evaluate(async (positions) => {
    const { houseAudio } = await import('/acoustics.js')
    const { rooms, room } = await import('/plan.js')
    async function render(seconds, settings, control, rate = 44100) {
      const c = new OfflineAudioContext(2, seconds * rate, rate)
      const mixer = houseAudio(c, settings)
      const media = await mixer.prepare()
      if (!media.every(Boolean)) throw Error('A shipped sound bank could not be decoded')
      const errors = []
      const frame = (t) => {
        try {
          control(mixer, t)
        } catch (e) {
          errors.push(e.message)
        }
      }
      frame(0)
      for (let i = 1; i < 8 * seconds; i++) {
        const time = i / 8
        c.suspend(time).then(() => {
          frame(time)
          return c.resume()
        })
      }
      const pcm = await c.startRendering()
      if (errors.length) throw Error(errors.join())
      const left = pcm.getChannelData(0),
        right = pcm.getChannelData(1)
      return (a = 0, b = seconds) => {
        let peak = 0,
          l = 0,
          r = 0,
          stereo = 0,
          dc = 0,
          delta = 0,
          n = 0
        for (let i = Math.floor(a * rate); i < Math.floor(b * rate); i++) {
          const x = left[i],
            y = right[i]
          peak = Math.max(peak, Math.abs(x), Math.abs(y))
          if (i > 0) delta = Math.max(delta, Math.abs(x - left[i - 1]), Math.abs(y - right[i - 1]))
          dc += x + y
          l += x * x
          r += y * y
          stereo += Math.abs(x - y)
          n++
        }
        return {
          peak,
          rms: Math.sqrt((l + r) / (2 * n)),
          dc: dc / (n * 2),
          delta,
          stereo: stereo / n,
          balance: l ? Math.sqrt(r / l) : null,
        }
      }
    }
    const events = [
      'click',
      'card',
      'reveal',
      'tile',
      'die',
      'brass',
      'bell',
      'open',
      'turn',
      'send',
      'win',
      'loss',
      'draw',
    ]
    const hit = await render(
      events.length * 2,
      { effects: 80, ambience: 0, music: 0 },
      (m, t) => {
        if (t % 2 === 0) m.impact(events[t / 2])
      },
      48000,
    )
    const effects = Object.fromEntries(events.map((name, i) => [name, hit(i * 2, i * 2 + 1.48)]))
    const table = await render(
      positions.length + 5,
      { effects: 80, ambience: 0, music: 0 },
      (m, t) => {
        if (!Number.isInteger(t)) return
        if (t < positions.length) {
          const data = positions[t]
          m.playAction(data, data.actions[0].id)
        } else {
          const offset = t - positions.length
          const data = positions.find((row) => row.id === 'five')
          if (!offset) m.playAction(data, '-1')
          if (offset === 1) m.playAction(data, '0')
          if (offset === 2) m.playAction(data, '10')
          if (offset === 3) m.playAction({ ...data, play: false }, '10')
          if (offset === 4) m.playAction({ ...data, over: true }, '10')
        }
      },
      24000,
    )
    const at = positions.length
    const actionLevels = Object.fromEntries(
      positions.map((row, index) => [row.id, table(index, index + 0.45).peak]),
    )
    const columns = [table(at + 1, at + 1.32).balance, table(at + 2, at + 2.32).balance]
    const rejected = [table(at + 0.64, at + 0.98).peak, table(at + 3.61, at + 4.93).peak]
    const airOnly = { effects: 0, ambience: 65, music: 0 }
    const tour = await render(
      rooms.length,
      airOnly,
      (m, t) => {
        const r = rooms[Math.floor(t)]
        m.update(r.id, { ...r, yaw: 0 }, true)
      },
      24000,
    )
    const spaces = Object.fromEntries(rooms.map((r, i) => [r.id, tour(i + 0.41, i + 0.99)]))
    const turn = await render(8, airOnly, (m, t) => {
      m.update('promenade', { x: 3.4, z: 71.4, yaw: t < 4 ? 0 : Math.PI }, true)
    })
    const gait = await render(7, { ambience: 0, effects: 80, music: 0 }, (m, t) => {
      m.update('arena', { x: 0, z: t < 1 ? 0 : t < 2 ? 1 : t < 4 ? 7 : t < 5 ? 8 : 9, yaw: 0 }, t < 5)
    })
    const score = await render(11, { ambience: 0, effects: 0, music: 63 }, (m, t) => {
      if (t === 1.25 || t === 5.5) m.setEnabled(false)
      if (t === 3.25 || t === 6.25) m.setEnabled(true)
      const r = room(t < 3 ? 'orangery' : t < 6 ? 'horology' : 'mint')
      m.update(r.id, { ...r, yaw: 0.35 }, false, { round: t < 7 ? 2 : 6, over: t > 9 })
      if (t >= 7) m.impact('win') // This bus must remain muted.
    })
    const clock = await render(14, { ambience: 0, effects: 80, music: 0 }, (m, t) => {
      const now = 40000 + t * 1000
      const match = { key: 'turn', play: true, deadline: 52000 }
      if (t < 1) {
        delete match.deadline
        match.expires = 3640000
      }
      if (t >= 9 && t < 10) Object.assign(match, { key: 'waiting', deadline: now + 4000, play: false })
      if (t >= 10 && t < 11) Object.assign(match, { key: 'sealed', deadline: now + 4000, sealed: '0' })
      if (t >= 11 && t < 12) Object.assign(match, { key: 'auto', deadline: now + 4000, auto: true })
      if (t >= 12 && t < 13) Object.assign(match, { key: 'over', deadline: now + 4000, over: true })
      m.update('arena', { x: 0, z: 5, yaw: 0 }, false, match, now)
    })
    const soak = await render(6, { ambience: 100, effects: 100, music: 100 }, (m, t) => {
      const r = room(t < 2 ? 'promenade' : t < 4 ? 'tunnel' : 'horology')
      m.update(r.id, { x: r.x + 1, z: r.z + 1 - t, yaw: t }, true)
      if (t % 0.5 === 0) for (const name of events) m.impact(name)
      if (t === 5) m.setEnabled(false)
    })
    return {
      effects,
      actionLevels,
      columns,
      rejected,
      spaces,
      bearing: [turn(0.45, 3.9), turn(4.45, 7.9)],
      footfalls: [gait(0, 0.98), gait(1, 1.86), gait(2.65, 3.86), gait(4, 4.89), gait(5.68, 6.9)],
      movements: [
        score(0.3, 1.14),
        score(1.44, 3.13),
        score(3.65, 5.39),
        score(5.7, 6.21),
        score(6.89, 9.01),
      ],
      reminders: [clock(0, 1.95), clock(2, 2.5), clock(3.45, 6.99), clock(7, 7.5), clock(8.45, 13.92)],
      stress: soak(0, 5),
      afterMute: soak(5.11, 5.99),
    }
  }, positions)
  if (process.env.REPORT) writeFileSync(process.env.REPORT, JSON.stringify(report, null, 2))
  console.table([report.stress, report.afterMute])
  console.log(
    'First legal actions',
    positions.length,
    'Gomoku R/L',
    report.columns,
    'Rejected',
    report.rejected,
  )
  for (const [id, level] of Object.entries(report.actionLevels))
    assert.ok(level > 0.035 && level < 0.9, id + ' ' + level)
  assert.ok(report.columns[0] < 0.85 && report.columns[1] > 1.2)
  assert.deepEqual(report.rejected, [0, 0])
  console.log(
    'Right/left RMS before and after facing away',
    report.bearing.map((v) => v.balance),
  )
  for (const [name, v] of Object.entries({ ...report.effects, ...report.spaces })) {
    assert.ok(v.peak > 0.001 && v.peak < 0.85 && v.rms > 0.00012, name + ' signal')
    assert.ok(Math.abs(v.dc) < 0.002, name + ' DC')
  }
  assert.ok(report.bearing[0].balance > 1.27 && report.bearing[1].balance < 0.78)
  for (const sequence of [report.footfalls, report.reminders, report.movements]) {
    console.log(
      'Measurement windows',
      sequence.map((v) => v.peak),
    )
    for (const [index, v] of sequence.entries()) {
      const audible = sequence === report.movements ? index % 2 === 0 : index % 2 === 1
      if (audible) assert.ok(v.peak > 0.01)
      else assert.equal(v.peak, 0)
    }
  }
  assert.ok(report.stress.peak < 0.88 && report.stress.peak > 0.32)
  assert.equal(report.afterMute.peak, 0)
  assert.deepEqual(errors, [])
  console.log(
    Object.keys(report.effects).length,
    'actions,',
    Object.keys(report.spaces).length,
    'spaces, two bearings, three movements, steps, timed turns, overlap and mute passed.',
  )
} finally {
  await browser.close()
}
