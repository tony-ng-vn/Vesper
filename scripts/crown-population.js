// Offline four-seat stress test. Train a pool of completed public games,
// choose a cycle in development and test it in a disjoint sample.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { crownPlace } from '../public/programme.js'
import { start, play, view, bot, shuffle } from '../server/games.js'
import { roster } from '../server/survival.js'
import { exposedOrder, prizeOrder, reply, replayPool, rankAt } from './crown-reply.js'
import { cpu, keyed, options } from './bot-tools.js'

const args = options()
const train = Number(args.train || 4100001)
const size = Number(args.size || 1200)
const develop = Number(args.develop || 4200001)
const screen = Number(args.screen || 80)
const seed = Number(args.seed || 4300001)
const count = Number(args.count || 320)
for (const x of [train, size, develop, screen, seed, count]) assert(Number.isSafeInteger(x) && x > 0)
assert(train + size <= develop && develop + screen <= seed)
const data = JSON.parse(readFileSync(new URL('../docs/checks/rivalry.json', import.meta.url)))
const [earlier, later] = data.search.search.map((history) => history.at(-1).plan)
const known = { ascending: '1234567', earlier, later }
for (const row of Object.values(known)) assert([...row].sort().join('') === '1234567')
const strategies = ['old', 'resident', 'ascending', 'earlier', 'later', 'rush', 'pool', 'tracking']
// Every generation winner from the two earlier searches can enter
// the challenge, before any development or holdout results are seen.
const duelists = strategies.slice()
for (const { plan } of data.search.search.flat())
  if (!Object.values(known).includes(plan)) {
    known[plan] = plan
    duelists.push(plan)
  }
const fields = {
  old: ['old', 'old', 'old'],
  resident: ['resident', 'resident', 'resident'],
  mixed: ['resident', 'resident', 'old'],
  urgent: ['resident', 'old', 'rush'],
  learning: ['resident', 'old', 'tracking'],
  adoption: ['resident', 'resident', 'later'],
}
const digest = createHash('sha256')
const seats = [0, 1, 2, 3]
const note = (row, key, n = 1) => (row[key] = (row[key] || 0) + n)
let choose,
  tables = 0
function table(k, players, archive) {
  const random = (...tags) => keyed(['crown-population.1', k, ...tags])
  const deal = random('deal')
  Math.random = random('positions')
  const positions = shuffle(seats)
  const labels = seats.map((i) => players[positions.indexOf(i)])
  Math.random = deal
  const names = shuffle(roster).slice(0, 4)
  const s = start('crown', names)
  s.skill = 'expert'
  s.prepared = labels.map((label, i) =>
    label === 'resident' ? { game: 'crown', name: names[i], facts: [] } : null,
  )
  const streams = seats.map((i) => random('seat', i))
  const rail = prizeOrder(view(s, 0).strip)
  while (!s.over)
    for (const i of seats) {
      const kind = labels[i]
      const previous = s.recalled || []
      const rng = streams[i]
      Math.random = rng
      let move
      if (kind === 'old' || kind === 'resident') move = bot(s, i)
      else if (known[kind]) move = known[kind][rail[previous.length]]
      else {
        const v = view(s, i)
        if (kind === 'rush') move = v.hint.startsWith('Ash') ? v.hand[0] : v.hand.at(-1)
        else {
          assert(kind === 'pool' || kind === 'tracking')
          move = choose(v, previous, kind === 'tracking' ? 5 : 0, rng)
        }
      }
      Math.random = deal
      assert(play(s, i, move), [k, i, kind, move].join('/'))
    }
  tables++
  digest.update(JSON.stringify([k, players, positions, rail, s.recalled, s.score]) + '\n')
  if (archive) for (const i of seats) archive.push(exposedOrder(rail, s.recalled, i))
  const awards = positions.map((i) => crownPlace(s.score, i))
  assert.equal(
    awards.reduce((a, b) => a + b),
    12,
  )
  return {
    awards,
    rail,
    target: positions[0],
    wins: positions[0] === s.winner,
    actions: s.recalled.map((row) => row[positions[0]]),
    burn: Object.values(s.awards).filter((x) => x < 0).length,
    blank: s.score.every((x) => !x),
  }
}

function stats(a, b, z = 1.96) {
  const diff = a.map((x, i) => x - b[i])
  const mean = diff.reduce((sum, x) => sum + x, 0) / diff.length
  const sum = diff.reduce((s, x) => s + (x - mean) ** 2, 0)
  const spread = z * Math.sqrt(sum / (diff.length * Math.max(1, diff.length - 1)))
  return { mean, low: mean - spread, high: mean + spread }
}

function challenge(field) {
  const actors = Object.fromEntries(strategies.map((x) => [x, {}]))
  const outcomes = Object.fromEntries(strategies.map((x) => [x, []]))
  const change = {}
  for (let k = seed; k < seed + count; k++) {
    let baseline
    for (const kind of strategies) {
      const row = actors[kind]
      const r = table(k, [kind, ...field])
      outcomes[kind].push(r.awards[0])
      note(row, 'pieces', r.awards[0])
      note(row, 'wins', +r.wins)
      note(row, 'burn', r.burn)
      note(row, 'blank', +r.blank)
      note(row, 'high', +(r.actions[0] >= 6))
      if (kind === 'pool') baseline = r.actions
      if (kind === 'tracking') {
        const first = r.actions.findIndex((x, i) => x !== baseline[i])
        assert(first !== 0 && first !== 6)
        note(change, first < 0 ? 'none' : String(first + 1))
      }
    }
  }
  return {
    actors,
    change,
    againstPool: stats(outcomes.tracking, outcomes.pool),
    againstResidents: stats(outcomes.tracking, outcomes.resident),
    poolAgainstResidents: stats(outcomes.pool, outcomes.resident),
    scheduleAgainstResidents: stats(outcomes.later, outcomes.resident),
    scheduleChange: stats(outcomes.later, outcomes.earlier),
  }
}

// The remaining two players use ordinary Expert and resident policies.
// For each deal swap the two focal policies across their assigned seats.
function contest(a, b, first, n, z) {
  const left = [],
    right = []
  for (let k = first; k < first + n; k++) {
    const one = table(k, [a, b, 'old', 'resident']).awards
    const two = table(k, [b, a, 'old', 'resident']).awards
    left.push((one[0] + two[1]) / 2)
    right.push((one[1] + two[0]) / 2)
  }
  return stats(left, right, z)
}
function discover() {
  const edge = {}
  for (const [i, a] of duelists.entries())
    for (const b of duelists.slice(i + 1)) {
      const { mean } = contest(a, b, develop, screen)
      edge[a + '/' + b] = mean
      edge[b + '/' + a] = -mean
    }
  let selected
  for (const [i, a] of duelists.entries())
    for (const b of duelists.slice(i + 1))
      for (const c of duelists.slice(i + 1))
        if (b !== c) {
          const gaps = [edge[a + '/' + b], edge[b + '/' + c], edge[c + '/' + a]]
          const smallest = Math.min(...gaps)
          if (!selected || smallest > selected.smallest) selected = { order: [a, b, c], gaps, smallest }
        }
  const holdout = selected.order.map((a, i) =>
    contest(a, selected.order[(i + 1) % 3], seed, count, 2.394),
  )
  return { selected, holdout, confirmed: holdout.every((x) => x.low > 0) }
}
// Monte Carlo estimate of the multiclass Brier score. Counting ordered
// pairs of matching samples estimates the sum of squares without adding
// a bias for the finite number of draws. Lower prediction loss is better.
function predict(pool, record, rail, rng) {
  const actual = Array(7).fill(0)
  const loss = [0, 0]
  for (let j = 1; j <= 5; j++) {
    actual[rail[j - 1]] = record[rail[j - 1]]
    const calls = [pool(actual, 0), pool(actual, 5)]
    const counts = [new Int16Array(8), new Int16Array(8)]
    const n = 64
    for (let q = 0; q < n; q++) {
      const u = rng()
      for (let i = 0; i < 2; i++) counts[i][rankAt(calls[i](u), rail[j])]++
    }
    for (let i = 0; i < 2; i++) {
      const same = counts[i].reduce((sum, c) => sum + c * (c - 1), 0)
      loss[i] += (1 + same / (n * (n - 1)) - (2 * counts[i][record[rail[j]]]) / n) / 5
    }
  }
  return loss
}
function accuracy(pool, kind) {
  const results = [[], []]
  for (let step = 0; step < count; step++) {
    const k = seed + step
    const players =
      kind === 'familiar'
        ? seats.map((i) => (i < step % 5 ? 'resident' : 'old'))
        : [kind, 'old', 'resident', 'resident']
    const archive = []
    const { rail, target } = table(k, players, archive)
    const scored = kind === 'familiar' ? seats : [target]
    const sums = [0, 0]
    for (const seat of scored) {
      const rng = keyed(['crown-accuracy.1', k, seat])
      const pair = predict(pool, archive[seat], rail, rng)
      for (let q = 0; q < 2; q++) sums[q] += pair[q] / scored.length
    }
    for (let i = 0; i < 2; i++) results[i].push(sums[i])
  }
  const [base, tracking] = results.map((row) => row.reduce((sum, v) => sum + v, 0) / row.length)
  return { base, tracking, delta: stats(results[1], results[0]) }
}

const original = Math.random
const result = { train, size, develop, screen, seed, count, known, fields: {} }
try {
  const begin = cpu()
  const records = []
  for (let k = 0; k < size; k++)
    table(
      train + k,
      seats.map((i) => (i < k % 5 ? 'resident' : 'old')),
      records,
    )
  result.records = records.length
  result.distinct = new Set(records.map((row) => row.join(''))).size
  const pool = replayPool(records)
  choose = reply(pool, keyed(['crown-population.1', train, 'opening']))
  console.error('pool', records.length, 'distinct', result.distinct)
  result.accuracy = Object.fromEntries(
    ['familiar', 'earlier', 'later', 'ascending', 'rush'].map((kind) => [kind, accuracy(pool, kind)]),
  )
  console.error('accuracy', result.accuracy.familiar)
  result.duelists = duelists
  result.cycle = discover()
  console.error('cycle', result.cycle.selected, result.cycle.confirmed)
  for (const [label, background] of Object.entries(fields)) {
    result.fields[label] = challenge(background)
    console.error(label, 'CPU', Math.round((cpu() - begin) / 1000))
  }
  result.tables = tables
  result.hash = digest.digest('hex')
  result.cpuUs = cpu() - begin
} finally {
  Math.random = original
}
console.log(JSON.stringify(result))
