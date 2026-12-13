import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { root } from './local.mjs'
const { emptyHouse, house } = await import(join(root, 'server/network.js'))
const { tableArrival } = await import(join(root, 'public/plan.js'))

// Seed a preceding season using the dealer, actual player projections and
// only legal commands. The worker under test never sees a fabricated book.
export function makeHouse(tables) {
  const db = emptyHouse(),
    sockets = new Map(),
    h = house(db, sockets, null, true)
  const awards = [],
    worker = [randomUUID(), randomUUID()]
  function join(index) {
    const peer = {
      index,
      id: randomUUID(),
      owner: worker[index % 2],
      emit(name, value) {
        if (name === 'state') this.state = structuredClone(value)
      },
      send(verb, body) {
        const { key, seq, day, phase } = this.state.season || {}
        h.receive(this, { verb, owner: this.user, key, seq, day, phase, ...body })
      },
    }
    h.connect(peer)
    return peer
  }
  const guests = Array.from({ length: tables * 12 }, (_, i) => join(i))
  db.online = Object.fromEntries(
    guests.map((p) => [p.user, { id: p.id, owner: p.owner, ordered: true, until: Date.now() + 24000 }]),
  )
  const flush = () => {
    h.publish()
    if (h.completed.length) awards.push(...h.completed.splice(0))
  }
  function play(edition) {
    flush()
    const launch = []
    for (let i = 0; i < tables; i++) {
      const seats = guests.slice(i * 12, i * 12 + 12)
      const [host] = seats
      Object.assign(db.users[host.user], tableArrival('crown'))
      host.send('create', {
        game: 'crown',
        mode: 'private',
        config: { format: 'twelve', edition: 1 + ((i + edition - 1) % 3) },
      })
      const { key } = host.state.lobby
      for (const p of seats.slice(1)) p.send('join', { code: key })
      host.send('launch', { key })
      launch.push(seats)
    }
    flush()
    for (let i = 0; launch.some(([host]) => host.state.season.phase !== 'complete'); i++) {
      assert.ok(i < 11)

      for (const seats of launch) {
        const waiting = seats[0].state.season.waiting
        for (const p of seats) if (waiting.includes(p.user)) p.send('ready')
      }
      flush()
      for (let j = 0; launch.some(([host]) => host.state.season.running); j++) {
        assert.ok(j < 200)
        for (const p of guests) {
          const m = p.state.match
          if (!m) continue
          if (m.over) p.send('dismiss', { key: m.key })
          else if (m.actions.length)
            p.send('act', {
              key: m.key,
              rev: m.rev,
              seat: m.seat,
              id: m.actions[(m.rev + m.seat) % m.actions.length].id,
            })
        }
        flush()
      }
      for (const p of guests) if (p.state.match) p.send('dismiss', { key: p.state.match.key })
      flush()
    }
    for (const p of guests) p.send('end')
    flush()
    return { awards: awards.splice(0) }
  }
  return { play, db }
}
