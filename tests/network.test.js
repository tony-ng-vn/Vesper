import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { servers, until as waitFor } from './continuity-fixture.js'
const until = (read, timeout = 5000) => waitFor(read, timeout)

test(
  'public and private play, isolation, chat, alliance, restarts, tournament',
  { timeout: 90000 },
  async (t) => {
    const start = servers(t, 'sqlite', { legacy: true })
    let host = await start()
    let a = await host.open(),
      b = await host.open(),
      c = await host.open()
    a.sendAction('move', { x: 0, z: 4, yaw: 0 })
    await until(() => b.people.some((p) => p.id === a.s.me.id && p.z === 4))
    a.sendAction('chat', { to: b.s.me.id, text: 'secret' })
    await until(() => b.chats.length)
    assert.equal(c.chats.length, 0)
    a.sendAction('ally', { to: b.s.me.id })
    await until(() => b.s.me.offers.length)
    b.sendAction('ally', { to: a.s.me.id })
    await until(() => a.s.me.allies.length)
    b.sendAction('gift', { to: a.s.me.id })
    await until(() => a.s.me.pieces === 4)
    a.sendAction('create', { game: 'crown', mode: 'private' })
    await until(() => a.s.lobby)
    assert.equal(c.s.available.length, 0)
    b.sendAction('join', { code: a.s.lobby.key })
    await until(() => a.s.match && b.s.match)
    let before = JSON.stringify(b.s.match)
    a.act('7')
    await until(() => !a.s.match.play)
    assert.equal(JSON.stringify(b.s.match), before)
    let { token } = a
    a.close()
    a = await host.open({ token })
    assert.equal(a.s.match.play, false)
    assert.equal(a.s.match.round, 1)
    b.act('3')
    await until(() => a.s.match.round === 2)
    assert.deepEqual(a.s.match.score, [3, 0])
    let bt = b.token
    await host.stop()
    host = await start()
    a = await host.open({ token })
    b = await host.open({ token: bt })
    assert.equal(a.s.match.round, 2)
    while (!a.s.match.over) {
      let round = a.s.match.round
      a.act(a.s.match.actions[0].id)
      b.act(b.s.match.actions.at(-1).id)
      await until(() => [a, b].every((p) => p.s.match.over || p.s.match.round > round))
    }
    assert.deepEqual(a.s.match.score, b.s.match.score)
    for (let p of [a, b]) p.sendAction('dismiss')
    await until(() => !a.s.match && !b.s.match)
    a.sendAction('create', { game: 'crown', mode: 'open' })
    await until(() => b.s.available.length)
    b.sendAction('join', { code: b.s.available[0].key })
    await until(() => a.s.match && b.s.match)
    b.sendAction('resign')
    await until(() => a.s.match.over && b.s.match.over)
    assert.equal(a.s.match.winner, 0)
    for (let p of [a, b]) p.sendAction('dismiss')
    await until(() => !a.s.match && !b.s.match)
    a.sendAction('create', {
      game: 'crown',
      mode: 'private',
      config: { count: 3, playlist: ['twenty'], duel: 'twenty', exile: true, final: 'twenty' },
    })
    await until(() => a.s.lobby)
    b.sendAction('join', { code: a.s.lobby.key })
    await until(() => b.s.lobby)
    a.sendAction('launch')
    await until(() => a.s.season && b.s.season)
    let phases = new Set()
    while (a.s.season.phase !== 'complete' || a.s.match || b.s.match) {
      await until(() => a.s.season.phase === b.s.season.phase)
      let { phase, day } = a.s.season
      phases.add(phase)
      for (let p of [a, b]) p.sendAction('ready')
      await until(
        () => a.s.season.running || a.s.season.phase !== phase || a.s.season.day !== day || a.s.match,
      )
      let ttl = Date.now() + 20000
      while ([a, b].some((c) => c.s.season.running || c.s.match)) {
        assert.ok(Date.now() < ttl)
        for (let p of [a, b]) {
          let m = p.s.match
          if (m?.over) p.sendAction('dismiss')
          else if (m?.play) p.act(m.actions.at(-1).id)
        }
        await delay(55)
      }
    }
    assert.equal(a.s.season.winner, b.s.season.winner)
    assert.deepEqual([...phases], ['main', 'duel', 'exile', 'final'])
    a.sendAction('end')
    b.sendAction('end')
    await until(() => !a.s.season && !b.s.season)
  },
)
test('council alcoves, gate, practice partner and conversation privacy', async (t) => {
  const start = servers(t, 'sqlite', { legacy: true })
  const host = await start()
  let a = await host.open(),
    b = await host.open(),
    c = await host.open()
  for (let [i, p] of [a, b, c].entries()) p.sendAction('move', { x: [21, 22, 27][i], z: 20, yaw: 0 })
  await until(() => a.people.every((q) => q.z === 20))
  a.sendAction('chat', { text: 'west alcove' })
  await until(() => b.chats.length)
  assert.equal(c.chats.length, 0)
  assert.equal(a.s.me.open, false)
  a.sendAction('move', { x: 0, z: -54, yaw: 0 })
  a.sendAction('unlock', { code: '739' })
  await until(() => a.s.me.open)
  a.sendAction('move', { x: -4, z: 2, yaw: 0 })
  a.sendAction('partner', { to: 'bot0' })
  await until(() => a.s.me.partner === 'bot0')
  a.sendAction('create', { game: 'crown', mode: 'practice' })
  await until(() => a.s.match)
  assert.equal(a.s.match.names[1], 'Mara')
  a.sendAction('resign')
  await until(() => a.s.match.over)
  assert.equal(a.s.me.history.bot0.played, 1)
})
test('eight-seat Crown & Ash mixes clients with bots and keeps bids sealed', async (t) => {
  const start = servers(t, 'sqlite', { legacy: true })
  const host = await start()
  let a = await host.open(),
    b = await host.open(),
    c = await host.open()
  a.sendAction('move', { x: 0, z: 4, yaw: 0 })
  a.sendAction('create', { game: 'crown', mode: 'open', config: { count: 8, group: true } })
  await until(() => a.s.lobby)
  for (let p of [b, c]) p.sendAction('join', { code: a.s.lobby.key })
  await until(() => a.s.lobby.ids.length === 3)
  a.sendAction('launch')
  await until(() => [a, b, c].every((p) => p.s.season))
  for (let p of [a, b, c]) p.sendAction('ready')
  await until(() => [a, b, c].every((p) => p.s.match))
  assert.equal(a.s.match.names.length, 8)
  let bView = JSON.stringify(b.s.match)
  a.act('7')
  await until(() => !a.s.match.play)
  assert.equal(JSON.stringify(b.s.match), bView)
  b.act('1')
  c.act('2')
  await until(() => a.s.match.round === 2)
  for (let p of [a, b, c]) p.sendAction('autoplay')
  await until(() => [a, b, c].every((p) => p.s.match.over), 12000)
  assert.deepEqual(a.s.match.score, b.s.match.score)
  assert.equal(c.s.season.phase, 'duel')
  assert.equal(c.s.season.bottom.length, 2)
})
