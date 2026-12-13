// Compare queue implementations against the same captured programme turns.
// Keep the guest views and all event bytes in process for this run only.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { emptyHouse, house } from '../server/network.js'
import { tableArrival } from '../public/plan.js'
import { wire } from '../public/stream.js'

function programme(edition) {
  const db = emptyHouse(),
    run = house(db, new Map())
  const frames = []
  function join(index) {
    const peer = {
      emit(name, value) {
        if (name === 'state') this.state = structuredClone(value)
        if (name === 'state' || name === 'people')
          frames.push({ index, name, value: name === 'state' ? this.state : value })
      },
      send(verb, body) {
        const { key, seq, day, phase } = this.state.season || {}
        run.receive(this, { verb, owner: this.user, key, seq, day, phase, ...body })
      },
    }
    run.connect(peer)
    return peer
  }
  const seats = Array.from({ length: 12 }, (_, i) => join(i))
  const [host] = seats
  Object.assign(db.users[host.user], tableArrival('crown'))
  host.send('create', { game: 'crown', mode: 'private', config: { format: 'twelve', edition } })
  const { key } = host.state.lobby
  for (const p of seats.slice(1)) p.send('join', { code: key })
  host.send('launch', { key })
  for (let i = 0; host.state.season.phase !== 'complete'; i++) {
    assert.ok(i < 11)
    const waiting = host.state.season.waiting
    for (const p of seats) if (waiting.includes(p.user)) p.send('ready')
    for (let j = 0; host.state.season.running; j++) {
      assert.ok(j < 200)
      for (const p of seats) {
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
    }
    for (const p of seats) if (p.state.match) p.send('dismiss', { key: p.state.match.key })
  }
  for (const p of seats) p.send('end')
  return frames
}
const inputs = process.argv.slice(2)
if (!inputs.length) inputs.push('.')
const implementations = await Promise.all(
  inputs.map(async (path) => {
    const store = pathToFileURL(join(resolve(path), 'server/store.js'))
    return (await import(store)).commitQueue
  }),
)
const captures = [1, 2, 3].map(programme)
const samples = inputs.map(() => [])
function replay(create) {
  const hash = createHash('sha256')
  let bytes = 0,
    deliveries = 0,
    scores = 0,
    collapsible = 0
  const start = process.cpuUsage(),
    time = performance.now()
  for (const tape of captures) {
    const eligible = new Set()
    const clients = Array.from({ length: 12 }, (_, i) => ({
      handshake: { auth: { wire } },
      emit(name, value) {
        if (
          name === 'update' &&
          Object.keys(value).length === 2 &&
          value.board?.tables &&
          Object.keys(value.board).length === 1
        ) {
          scores++
          if (eligible.has(i)) collapsible++
          eligible.add(i)
        } else eligible.delete(i)
        const payload = JSON.stringify([i, name, value])
        hash.update(payload)
        deliveries++
        bytes += Buffer.byteLength(payload)
      },
    }))
    const q = create(
      {
        commit() {
          eligible.clear()
        },
      },
      {},
      { changed: () => true, clean() {}, completed: [], lookups: [] },
    )
    for (const { index, name, value } of tape) {
      q.emit(clients[index], name, value)
      q.stage()
    }
    q.flush()
  }
  const cpu = process.cpuUsage(start)
  return {
    deliveries,
    bytes,
    scores,
    collapsible,
    cpuMs: Math.round((cpu.user + cpu.system) / 1000),
    wallMs: Math.round(performance.now() - time),
    digest: hash.digest('hex'),
  }
}
let reference
const order = inputs.map((_, i) => i)
for (const i of [...order, ...order.reverse()]) {
  const { digest, ...result } = replay(implementations[i])
  reference ??= digest
  assert.equal(digest, reference, 'changed observable frames, implementation ' + i)
  samples[i].push(result)
}
console.log(
  JSON.stringify(
    { frames: captures.map((list) => list.length), wire, identical: true, samples },
    null,
    2,
  ),
)
