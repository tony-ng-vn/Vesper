// Render the playable Web Audio graph without a GPU. Compare the background
// to an otherwise identical waiting table, where machinery is intentionally
// silent, so the measured position belongs to the clock alone.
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
  const report = await page.evaluate(async () => {
    const { houseAudio } = await import('/acoustics.js')
    const { room } = await import('/plan.js')
    const sr = 44100
    async function render(duration, ambience, trigger) {
      const c = new OfflineAudioContext(2, Math.ceil(sr * duration), sr)
      const m = houseAudio(c, { effects: ambience ? 0 : 80, ambience, music: 0 })
      if (!(await m.prepare()).every(Boolean)) throw Error('Bank unavailable')
      trigger(m, c)
      const result = await c.startRendering()
      return [result.getChannelData(0), result.getChannelData(1)]
    }
    const energy = (samples, dry) =>
      samples.map((side, i) => {
        let total = 0
        for (let n = 0; n < side.length; n++) total += (side[n] - (dry ? dry[i][n] : 0)) ** 2
        return Math.sqrt(total / side.length)
      })
    const balance = ([left, right]) => right / left
    async function mechanism(id, x, z = -7.17) {
      const r = room(id)
      const position = { x: r.x + x, z: r.z + z, yaw: 0 }
      const take = (match) =>
        render(2.5, 65, (m, c) => {
          const sample = () => m.update(id, position, false, match)
          sample()
          c.suspend(1.9).then(() => {
            sample()
            return c.resume()
          })
        })
      return energy(await take(null), await take({ play: false }))
    }
    const clock = []
    for (const x of [-7, 7]) clock.push(balance(await mechanism('horology', x)))
    const card = []
    for (const id of ['1', '7']) {
      const hand = Array.from({ length: 7 }, (_, i) => ({ id: String(i + 1), kind: 'card' }))
      card.push(
        balance(
          energy(
            await render(0.8, 0, (m) => m.playAction({ id: 'crown', play: true, actions: hand }, id)),
          ),
        ),
      )
    }
    const actor = houseAudio(new OfflineAudioContext(2, sr, sr))
    actor.update('home', room('home'), false)
    const clap = (id, x) => actor.social('clap', { id, x, z: 0, room: 'home' })
    const simultaneous = [clap(1, 22), clap(1, 22), clap(2, 26)]
    const crowded = Array.from({ length: 6 }, (_, i) => clap(i + 3, 30.5))
    crowded.push(clap(9, 31.8), clap(10, 24.6))
    async function materials(kind, a, b) {
      const play = (surface) =>
        render(1.5, 0, (m) => {
          if (!m.social(kind, null, surface)) throw Error(kind)
        })
      const one = await play(a)
      const two = await play(b)
      return [energy(one)[0], energy(two)[0], energy(one, two)[0]]
    }
    async function stairs(peer) {
      // Same sidestep at two heights in the Undercroft. The central
      // stair has metal treads. The lower landing is stone.
      const take = (z) =>
        render(0.8, peer ? 65 : 0, (m, c) => {
          m.update('tunnel', { x: 0, z }, true)
          c.suspend(0.24).then(() => {
            if (peer) m.visitorStep(1, z)
            else m.update('tunnel', { x: 1, z }, true)
            return c.resume()
          })
        })
      return energy(await take(-40), await take(-46))
    }
    const c = new AudioContext()
    let graphs = 0
    const convolver = c.createConvolver.bind(c)
    c.createConvolver = () => {
      const node = convolver()
      graphs++
      const disconnect = node.disconnect.bind(node)
      node.disconnect = () => {
        graphs--
        disconnect()
      }
      return node
    }
    const live = houseAudio(c)
    for (let i = 0; i < 4; i++) {
      live.impact('card')
      live.setEnabled(false)
      live.setEnabled(true)
    }
    live.impact('card')
    await new Promise((done) => setTimeout(done, 130))
    const resumeGraphs = graphs
    live.setEnabled(false)
    await new Promise((done) => setTimeout(done, 130))
    await c.close()
    return {
      graphs: [resumeGraphs, graphs],
      stair: await stairs(false),
      guestStair: await stairs(true),
      clock,
      card,
      simultaneous,
      crowded,
      doorway: await mechanism('library', 10.8, 0),
      wall: await mechanism('library', -10.8, 0),
      locked: await mechanism('tunnel', 0, -10.8),
      still: await mechanism('home', 0),
      seat: await materials('sit', { seat: 'chair' }, { seat: 'bed' }),
      tray: await materials('serve', { holding: 'tea' }, { holding: 'cake' }),
    }
  })
  console.log(report)
  for (const [left, right] of [report.clock, report.card]) {
    assert.ok(left > 0 && left < 0.8)
    assert.ok(Number.isFinite(right) && right > 1.25)
  }
  assert.ok(report.stair.every((rms) => rms > 0.001))
  assert.ok(report.guestStair.every((rms) => rms > 0.001))
  assert.deepEqual(report.graphs, [1, 0])
  assert.deepEqual(report.simultaneous, [true, false, true])
  assert.deepEqual(report.crowded, [true, true, true, true, true, true, false, true])
  assert.ok(report.doorway[1] > 0.0001 && report.doorway[1] > 2 * report.doorway[0])
  for (const room of [report.wall, report.locked]) assert.ok(room.every((rms) => rms < 0.00001))
  assert.ok(report.still.every((rms) => rms < 0.00001))
  for (const [hard, soft, change] of [report.seat, report.tray])
    assert.ok(hard > 0.0005 && soft > 0.0005 && change > 0.0005)
} finally {
  await browser.close()
}
