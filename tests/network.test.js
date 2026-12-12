import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { io } from 'socket.io-client'
import { setTimeout as delay } from 'node:timers/promises'
import { once } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const path = join(mkdtempSync(join(tmpdir(), 'vesper-')), 'test.json')
let child,
  port,
  clients = []
async function server() {
  child = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, DATABASE_URL: '', VESPER_PREVIEW: '0', PORT: '0', VESPER_SAVE: path },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  let [output] = await once(child.stdout, 'data')
  port = +String(output).trim().split(' ').pop()
}
async function until(fn, timeout = 5000) {
  let end = Date.now() + timeout
  while (!fn()) {
    assert.ok(Date.now() < end, 'Timeout for ' + fn)
    await delay(24)
  }
}
async function connect(token) {
  let c = io('http://localhost:' + port, {
    auth: { token },
    transports: ['websocket'],
    reconnection: false,
  })
  c.on('welcome', (d) => (c.token = d.token))
  c.on('state', (d) => (c.state = d))
  c.on('people', (d) => (c.people = d))
  c.messages = []
  c.on('chat', (m) => c.messages.push(m))
  c.do = (verb, args) => c.emit('do', { verb, ...args })
  c.act = (id) => c.do('act', { key: c.state.match.key, rev: c.state.match.rev, id })
  clients.push(c)
  await until(() => c.state)
  return c
}
async function stop() {
  for (let c of clients) c.close()
  clients = []
  child.kill('SIGTERM')
  await once(child, 'exit')
}
test(
  'public and private play, isolation, chat, alliance, restarts, tournament',
  { timeout: 90000 },
  async () => {
    await server()
    try {
      let a = await connect(),
        b = await connect(),
        c = await connect()
      a.do('move', { x: 0, z: 4, yaw: 0 })
      await until(() => b.people.some((p) => p.id === a.state.me.id && p.z === 4))
      a.do('chat', { to: b.state.me.id, text: 'secret' })
      await until(() => b.messages.length)
      assert.equal(c.messages.length, 0)
      a.do('ally', { to: b.state.me.id })
      await until(() => b.state.me.offers.length)
      b.do('ally', { to: a.state.me.id })
      await until(() => a.state.me.allies.length)
      b.do('gift', { to: a.state.me.id })
      await until(() => a.state.me.pieces === 4)
      a.do('create', { game: 'crown', mode: 'private' })
      await until(() => a.state.lobby)
      assert.equal(c.state.available.length, 0)
      b.do('join', { code: a.state.lobby.key })
      await until(() => a.state.match && b.state.match)
      let before = JSON.stringify(b.state.match)
      a.act('7')
      await until(() => !a.state.match.play)
      assert.equal(JSON.stringify(b.state.match), before)
      let { token } = a
      a.close()
      a = await connect(token)
      assert.equal(a.state.match.play, false)
      assert.equal(a.state.match.round, 1)
      b.act('3')
      await until(() => a.state.match.round === 2)
      assert.deepEqual(a.state.match.score, [3, 0])
      let bt = b.token
      await stop()
      await server()
      a = await connect(token)
      b = await connect(bt)
      assert.equal(a.state.match.round, 2)
      while (!a.state.match.over) {
        let round = a.state.match.round
        a.act(a.state.match.actions[0].id)
        b.act(b.state.match.actions.at(-1).id)
        await until(() => [a, b].every((p) => p.state.match.over || p.state.match.round > round))
      }
      assert.deepEqual(a.state.match.score, b.state.match.score)
      for (let p of [a, b]) p.do('dismiss')
      await until(() => !a.state.match && !b.state.match)
      a.do('create', { game: 'crown', mode: 'open' })
      await until(() => b.state.available.length)
      b.do('join', { code: b.state.available[0].key })
      await until(() => a.state.match && b.state.match)
      b.do('resign')
      await until(() => a.state.match.over && b.state.match.over)
      assert.equal(a.state.match.winner, 0)
      for (let p of [a, b]) p.do('dismiss')
      await until(() => !a.state.match && !b.state.match)
      a.do('create', {
        game: 'crown',
        mode: 'private',
        config: { count: 3, playlist: ['twenty'], duel: 'twenty', exile: true, final: 'twenty' },
      })
      await until(() => a.state.lobby)
      b.do('join', { code: a.state.lobby.key })
      await until(() => b.state.lobby)
      a.do('launch')
      await until(() => a.state.season && b.state.season)
      let phases = new Set()
      while (a.state.season.phase !== 'complete' || a.state.match || b.state.match) {
        await until(() => a.state.season.phase === b.state.season.phase)
        let { phase, day } = a.state.season
        phases.add(phase)
        for (let p of [a, b]) p.do('ready')
        await until(
          () =>
            a.state.season.running ||
            a.state.season.phase !== phase ||
            a.state.season.day !== day ||
            a.state.match,
        )
        let ttl = Date.now() + 20000
        while ([a, b].some((c) => c.state.season.running || c.state.match)) {
          assert.ok(Date.now() < ttl)
          for (let p of [a, b]) {
            let m = p.state.match
            if (m?.over) p.do('dismiss')
            else if (m?.play) p.act(m.actions.at(-1).id)
          }
          await delay(55)
        }
      }
      assert.equal(a.state.season.winner, b.state.season.winner)
      assert.deepEqual([...phases], ['main', 'duel', 'exile', 'final'])
      a.do('end')
      b.do('end')
      await until(() => !a.state.season && !b.state.season)
    } finally {
      await stop()
    }
  },
)
test('council alcoves, gate, practice partner and conversation privacy', async () => {
  await server()
  try {
    let a = await connect(),
      b = await connect(),
      c = await connect()
    for (let [i, p] of [a, b, c].entries()) p.do('move', { x: [21, 22, 27][i], z: 20, yaw: 0 })
    await until(() => a.people.every((q) => q.z === 20))
    a.do('chat', { text: 'west alcove' })
    await until(() => b.messages.length)
    assert.equal(c.messages.length, 0)
    assert.equal(a.state.me.open, false)
    a.do('move', { x: 0, z: -54, yaw: 0 })
    a.do('unlock', { code: '739' })
    await until(() => a.state.me.open)
    a.do('move', { x: -4, z: 2, yaw: 0 })
    a.do('partner', { to: 'bot0' })
    await until(() => a.state.me.partner === 'bot0')
    a.do('create', { game: 'crown', mode: 'practice' })
    await until(() => a.state.match)
    assert.equal(a.state.match.names[1], 'Mara')
    a.do('resign')
    await until(() => a.state.match.over)
    assert.equal(a.state.me.history.bot0.played, 1)
  } finally {
    await stop()
  }
})
test('eight-seat Crown & Ash mixes clients with bots and keeps bids sealed', async () => {
  await server()
  try {
    let a = await connect(),
      b = await connect(),
      c = await connect()
    a.do('move', { x: 0, z: 4, yaw: 0 })
    a.do('create', { game: 'crown', mode: 'open', config: { count: 8, group: true } })
    await until(() => a.state.lobby)
    for (let p of [b, c]) p.do('join', { code: a.state.lobby.key })
    await until(() => a.state.lobby.ids.length === 3)
    a.do('launch')
    await until(() => [a, b, c].every((p) => p.state.season))
    for (let p of [a, b, c]) p.do('ready')
    await until(() => [a, b, c].every((p) => p.state.match))
    assert.equal(a.state.match.names.length, 8)
    let bView = JSON.stringify(b.state.match)
    a.act('7')
    await until(() => !a.state.match.play)
    assert.equal(JSON.stringify(b.state.match), bView)
    b.act('1')
    c.act('2')
    await until(() => a.state.match.round === 2)
    for (let p of [a, b, c]) p.do('autoplay')
    await until(() => [a, b, c].every((p) => p.state.match.over), 12000)
    assert.deepEqual(a.state.match.score, b.state.match.score)
    assert.equal(c.state.season.phase, 'duel')
    assert.equal(c.state.season.bottom.length, 2)
  } finally {
    await stop()
  }
})
