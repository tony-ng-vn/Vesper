// Compare one complete set of moves against a local copy of the earlier engine.
// baseline=$(mktemp -d)
// git archive be7b2e2 package.json 'public/*.js' 'server/*.js' | tar -x -C "$baseline"
// node scripts/line-profile.js --before="$baseline" --seed=295181 --deals=24
// node scripts/line-profile.js --before="$baseline" --seed=1098115 --deals=54
// For Bagh-Chal and Morris, archive the revision with the terminal
// capture fix immediately before the two boards changed projection.
// node scripts/line-profile.js --before="$baseline" --tables=pieces --seed=1697409 --deals=24
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { keyed, options } from './bot-tools.js'

const args = options()
const pieces = args.tables === 'pieces'
const seed = Number(args.seed ?? 295181)
const deals = Number(args.deals ?? 24)
assert(args.before && Number.isSafeInteger(seed) && Number.isSafeInteger(deals) && deals > 0)
async function load(folder) {
  const { start, play, view } = await import(new URL('games.js', folder))
  const { beginRecord, recordMove } = await import(new URL('records.js', folder))
  return { start, play, view, beginRecord, recordMove }
}
const prior = pathToFileURL(resolve(args.before, 'server') + '/')
const { decide } = await import(new URL('bots.js', prior))
const before = await load(prior)
const after = await load(new URL('../server/', import.meta.url))
assert.notEqual(before.view, after.view)

const games = [],
  positions = []
const users = { north: {}, south: {} }
const random = Math.random
try {
  for (let t = 0; t < deals; t++) {
    const id = pieces ? ['goats', 'mill'][t % 2] : ['five', 'blind', 'stack'][t % 3]
    Math.random = keyed([seed, id, t, -1])
    const s = before.start(id)
    // One in four is an earlier save without the current rule marker.
    if (!pieces && t % 4 === 0) {
      delete s.earlyDraw
      delete s.stackGuard
    }
    const init = structuredClone(s),
      moves = []
    while (!s.over) {
      positions.push(structuredClone(s))
      Math.random = keyed([seed, id, t, s.rev])
      const house = pieces ? t % 4 < 2 : t % 2 === 1
      const move = decide(before.view(s, s.turn), house ? 'house' : 'expert', s.recalled)
      assert(before.play(s, s.turn, move))
      moves.push(move)
      assert(moves.length < (pieces ? 500 : 200))
    }
    positions.push(s)
    games.push({ init, moves })
  }
} finally {
  Math.random = random
}

function replay(engine, { init, moves }) {
  const match = { s: structuredClone(init), human: true, ids: Object.keys(users) }
  match.record = engine.beginRecord(match, users)
  for (const move of moves) assert(engine.recordMove(match, match.s.turn, move, 'human'))
  return match
}
function stable(m) {
  delete m.record.started
  for (const e of m.record.events) delete e.ms
  return m
}
for (const row of games) assert.deepEqual(stable(replay(before, row)), stable(replay(after, row)))
for (const s of positions)
  for (const i of [0, 1]) {
    assert.equal(JSON.stringify(before.view(s, i)), JSON.stringify(after.view(s, i)))
  }

// The turn and waiting lanes include the final view of each seat.
// Recording includes the setup and all accepted moves, without bot search.
const actions = positions.length - games.length
const timer = process.threadCpuUsage ?? process.cpuUsage
console.log(
  JSON.stringify({
    seed,
    tables: pieces ? 'pieces' : 'lines',
    deals,
    actions,
    views: positions.length * 2,
    node: process.version,
    clock: timer.name,
  }),
)
let checksum = 0
function sample(engine, lane) {
  const start = timer()
  if (lane === 'record')
    for (const row of games) {
      const m = replay(engine, row)
      checksum += m.s.rev + m.record.events.length
    }
  else
    for (let pass = 0; pass < 3; pass++)
      for (const s of positions) {
        const v = engine.view(s, lane === 'turn' ? s.turn : 1 - s.turn)
        checksum += v.actions.length + v.cells.length + v.rev
      }
  const { user, system } = timer(start)
  return (user + system) / (lane === 'record' ? actions : 3 * positions.length)
}
for (const lane of ['turn', 'waiting', 'record']) {
  const samples = [[], []]
  for (let pair = 0; pair < 13; pair++)
    for (const i of pair % 2 ? [0, 1] : [1, 0]) {
      const time = sample(i ? after : before, lane)
      if (pair >= 2) samples[i].push(time)
    }
  const medianUs = samples.map((times) => [...times].sort((a, b) => a - b)[5])
  console.log(JSON.stringify({ lane, checksum, medianUs, samples }))
}
