import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSeason, stage, resolveStage } from '../server/survival.js'
import { negotiate } from '../server/accords.js'
import { twelveSheet } from '../server/twelve.js'
import { house, emptyHouse } from '../server/network.js'
import { tableArrival } from '../public/plan.js'

const config = { format: 'twelve', edition: 1 }

test('Reversing a private invitation cannot change the public draw with the same shuffle', (t) => {
  const players = Array.from({ length: 12 }, (_, k) => ({ id: 'p' + k, name: 'Guest ' + k }))
  const season = createSeason(players, config)
  while (season.day < 4) {
    const results = stage(season).pairs.map((ids) => ({ ids, winner: -1, score: ids.map(() => 0) }))
    resolveStage(season, results)
  }
  const [a, b, spectator] = season.members.filter((m) => m.alive)
  t.mock.method(Math, 'random', () => 0.27)
  function publish(from, to) {
    const game = structuredClone(season)
    negotiate(game, from.seed, { op: 'partner', target: to.seed })
    const offer = twelveSheet(game, to.id).desk.offers[0].id
    negotiate(game, to.seed, { op: 'accept', offer })
    stage(game)
    game.running = true
    const publicDraw = twelveSheet(game, spectator.id)
    assert.equal(publicDraw.desk, null)
    return publicDraw
  }
  assert.deepEqual(publish(a, b), publish(b, a))
})

test('A profile rename after enrolment cannot impersonate a rival at a season table', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  const db = emptyHouse()
  const h = house(db, new Map())
  const peer = {
    emit(name, body) {
      if (name === 'state') this.state = structuredClone(body)
    },
  }
  h.connect(peer)
  Object.assign(db.users[peer.user], tableArrival('crown'))
  function send(verb, body) {
    h.receive(peer, { verb, owner: peer.user, ...body })
  }
  send('create', { game: 'crown', mode: 'practice', config })
  const { members, key, phase, seq, day, sheet } = peer.state.season
  const mine = members.find((a) => a.id === peer.user)
  const table = sheet.pairs.find((pair) => pair.includes(mine.seed))
  const rival = table.find((n) => n !== mine.seed)
  send('name', { name: members[rival - 1].name })
  send('ready', { key, phase, seq, day })
  assert.deepEqual(
    peer.state.match.names,
    table.map((n) => members[n - 1].name),
  )
  send('autoplay', { key: peer.state.match.key })
  for (let i = 0; !peer.state.match.over; i++) {
    assert.ok(i < 40)
    t.mock.timers.tick(1000)
    h.tick()
  }
  send('dismiss', { key: peer.state.match.key })
  send('ready', { key, phase, seq: seq + 1, day: day + 1 })
  send('resign', { key: peer.state.match.key })
  assert.equal(peer.state.match.summary, 'Concession by ' + mine.name)
})
