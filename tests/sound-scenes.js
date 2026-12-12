// Use the actual downloaded loops in Chromium. Observe playback cursors,
// simulated request failures and a local gesture while the network is held.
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
  const results = await page.evaluate(async () => {
    const { houseAudio } = await import('/acoustics.js')
    const { room } = await import('/plan.js')
    const sr = 44100
    const original = window.fetch.bind(window)
    const requests = []
    let scenario = 'normal',
      resume
    const gate = new Promise((done) => {
      resume = done
    })
    window.fetch = async (path, opts) => {
      const file = path.split('/').pop()
      requests.push(file)
      if (scenario === 'hold') await gate
      if (['spaces-air.mp3', 'objects-short.mp3'].includes(file) && scenario === 'legacy')
        return new Response('', { status: 404 })
      if (file === 'spaces-air.mp3' && scenario === 'fail') return new Response('', { status: 503 })
      return original(path, opts)
    }
    // A real key event can run before the first animation callback.
    // Prove that a click alone cannot prepare unvisited rooms, that a
    // reactivation does not inherit the previous location, and that the
    // first real room may be anywhere, including outside.
    const live = new AudioContext()
    const house = houseAudio(live)
    house.impact('click')
    const pressed = requests.splice(0)
    await house.prepare()
    const unplaced = requests.splice(0)
    house.update('promenade', room('promenade'), true)
    await house.prepare()
    const outside = requests.splice(0)
    house.setEnabled(false)
    house.setEnabled(true)
    house.impact('card')
    await house.prepare()
    const resumed = requests.splice(0)
    house.update('arena', room('arena'), true)
    await house.prepare()
    const inside = requests.splice(0)
    house.setEnabled(false)
    await live.close()
    const dry = () => new OfflineAudioContext(2, sr, sr)
    const c = dry()
    const muted = houseAudio(c, { muted: true })
    await muted.prepare('arena')
    const m = houseAudio(c)
    const idle = requests.splice(0)
    scenario = 'hold'
    const pending = m.prepare('arena')
    const accepted = m.social('serve', null, { holding: 'tea' })
    m.impact('card')
    const samples = (await c.startRendering()).getChannelData(0)
    const firstSample = samples.findIndex((x) => Math.abs(x) > 0.0005)
    resume()
    const released = await pending
    const startup = requests.splice(0)
    scenario = 'normal'
    const tour = new OfflineAudioContext(2, sr * 2, sr)
    const nodes = [],
      seam = {}
    const create = tour.createBufferSource.bind(tour)
    tour.createBufferSource = () => {
      const node = create()
      const start = node.start.bind(node)
      node.start = (...args) => {
        if (node.loop) {
          const { buffer, loopStart, loopEnd } = node
          const pcm = buffer.getChannelData(0)
          const i = Math.round(loopStart * sr),
            j = Math.round(loopEnd * sr)
          const arr = [...pcm.subarray(j - 1100, j), ...pcm.subarray(i, i + 1100)]
          let energy = 0
          for (let p = 1; p < arr.length; p++) energy += (arr[p] - arr[p - 1]) ** 2
          const ratio = Math.abs(pcm[i] - pcm[j - 1]) / Math.sqrt(energy / (arr.length - 1))
          const label = Object.keys(seam).length
          seam[label] = ratio
          const mark = { at: tour.currentTime, start: loopStart, end: loopEnd, stopped: false }
          const stop = node.stop.bind(node)
          node.stop = (...args) => {
            mark.stopped = true
            stop(...args)
          }
          nodes.push(mark)
        }
        return start(...args)
      }
      return node
    }
    const scene = houseAudio(tour)
    const rooms = {}
    for (const name of ['arena', 'home', 'promenade', 'orangery', 'library', 'workshop']) {
      const loaded = await scene.prepare(name)
      if (!loaded.every(Boolean)) throw Error('Failed to decode ' + name)
      rooms[name] = requests.splice(0)
    }
    const visit = (id) => scene.update(id, room(id), true)
    visit('arena')
    const transitions = []
    for (const [i, id] of ['home', 'promenade', 'orangery', 'library', 'workshop'].entries()) {
      tour.suspend(0.24 * (i + 1)).then(() => {
        visit(id)
        transitions.push([id, nodes.length, nodes.filter((x) => !x.stopped).length])
        return tour.resume()
      })
    }
    await tour.startRendering()
    // A failed scene keeps local sound active and can fetch again after
    // the cooldown. A 404 from a mixed version gets the legacy pack once.
    const clock = Date.now
    const rig = houseAudio(dry(), { effects: 0, ambience: 65 })
    scenario = 'fail'
    const failed = await rig.prepare('library')
    const retry1 = await rig.prepare('library')
    const unavailable = requests.splice(0)
    Date.now = () => clock() + 31000
    scenario = 'normal'
    const retry2 = await rig.prepare('library')
    Date.now = clock
    const recovered = requests.splice(0)
    scenario = 'legacy'
    const old = houseAudio(dry())
    const fallback = await old.prepare('library')
    await old.prepare('workshop')
    const legacy = requests.splice(0)
    scenario = 'normal'
    async function crossing(delayed) {
      const ctx = new OfflineAudioContext(2, 2 * sr, sr)
      const m = houseAudio(ctx, { effects: 0, music: 0, ambience: 65 })
      const pos = (id, x) => ({ x: room(id).x + x, z: room(id).z, yaw: 0.12 })
      const first = delayed ? 'library' : 'arena'
      if (!delayed && !(await m.prepare()).every(Boolean)) throw Error('Missing loops')
      m.update(first, pos(first, 0), true)
      const approach = ctx.suspend(0.5)
      const cross = ctx.suspend(1)
      const finished = ctx.startRendering()
      await approach
      if (!delayed) m.update('arena', pos('arena', -11), true)
      await ctx.resume()
      await cross
      if (delayed && !(await m.prepare('library')).every(Boolean)) throw Error('Missing room')
      const at = ctx.currentTime
      m.update('library', pos('library', delayed ? 0 : 11), true)
      await ctx.resume()
      const output = await finished
      const power = (from, to) => {
        const i = Math.round((at + from) * sr)
        const j = Math.round((at + to) * sr)
        let sum = 0
        for (const side of [0, 1]) {
          const samples = output.getChannelData(side)
          for (let n = i; n < j; n++) sum += samples[n] ** 2
        }
        return sum / (j - i)
      }
      return (
        10 *
        Math.log10(delayed ? power(0.42, 0.82) / power(-0.45, -0.05) : power(0, 0.02) / power(-0.02, 0))
      )
    }
    return {
      doorwayDb: await crossing(false),
      decodedDb: await crossing(true),
      pressed,
      unplaced,
      outside,
      resumed,
      inside,
      idle,
      accepted,
      firstSample,
      released,
      startup,
      rooms,
      transitions,
      seam,
      loops: nodes.map((x) => [x.start, x.end]),
      failed,
      retry1,
      retry2,
      unavailable,
      recovered,
      fallback,
      legacy,
    }
  })
  console.log(JSON.stringify(results))
  assert.ok(Math.abs(results.doorwayDb) < 7, 'Abrupt gain loss on entering the Library')
  assert.ok(Math.abs(results.decodedDb) < 4, 'Large level change after delayed decode')
  assert.deepEqual(results.pressed, ['objects-short.mp3'])
  assert.deepEqual(results.unplaced, [])
  assert.deepEqual(results.outside, ['spaces-wind.mp3', 'spaces-water.mp3'])
  assert.deepEqual(results.resumed, [])
  assert.deepEqual(results.inside, ['spaces-hall.mp3'])
  assert.deepEqual(results.idle, [])
  assert.equal(results.accepted, true)
  assert.ok(results.firstSample >= 0 && results.firstSample < 2205)
  assert.ok(results.released.every(Boolean))
  assert.deepEqual(results.startup, ['objects-short.mp3', 'spaces-hall.mp3'])
  assert.deepEqual(results.rooms, {
    arena: ['objects-short.mp3', 'spaces-hall.mp3'],
    home: [],
    promenade: ['spaces-wind.mp3', 'spaces-water.mp3'],
    orangery: [],
    library: ['spaces-air.mp3'],
    workshop: ['spaces-forge.mp3'],
  })
  assert.deepEqual(results.transitions, [
    ['home', 2, 2],
    ['promenade', 6, 4],
    ['orangery', 6, 4],
    ['library', 8, 2],
    ['workshop', 10, 2],
  ])
  assert.ok(results.loops.every(([a, b]) => a === 0.08 && b === 6.08))
  assert.ok(Object.values(results.seam).every((v) => Number.isFinite(v) && v < 3.2))
  assert.deepEqual(results.failed, [true, false])
  assert.deepEqual(results.retry1, results.failed)
  assert.deepEqual(results.unavailable, ['objects-short.mp3', 'spaces-air.mp3'])
  assert.deepEqual(results.retry2, [true, true])
  assert.deepEqual(results.recovered, ['spaces-air.mp3'])
  assert.ok(results.fallback.every(Boolean))
  assert.deepEqual(results.legacy, ['objects-short.mp3', 'spaces-air.mp3', 'objects.mp3', 'spaces.mp3'])
} finally {
  await browser.close()
}
