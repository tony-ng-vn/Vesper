// Paired edition III play-offs on every legal order. All decisions use
// the actual table path. Only the results leading up to the cut and
// the unrelated second table are synthetic draws.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { opalBuyer } from '../public/programme.js'
import { prepareTable } from '../server/accords.js'
import { bot, play, start } from '../server/games.js'
import { roster } from '../server/survival.js'
import { openTwelve, resolveTwelve, twelveStage } from '../server/twelve.js'
import { cpu, keyed, options } from './bot-tools.js'

const orders = []
function walk(lots, left) {
  if (lots.length === 8) orders.push(lots)
  for (let k = 0; k < 3; k++)
    if (left[k]) {
      left[k]--
      walk([...lots, k], left)
      left[k]++
    }
}
walk([], [3, 3, 2])
assert.equal(orders.length, 560)
const args = options()
const count = Number(args.count || 1)
const seed = Number(args.seed || 1)
assert(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(seed) && seed > 0)
const digest = createHash('sha256')
const tie = (ids) => ({ ids, winner: -1, score: ids.map(() => 0) })
function fixture() {
  const season = openTwelve([], roster, 3)
  while (season.draw.stage !== 'playoff') resolveTwelve(season, twelveStage(season).pairs.map(tie))
  return season
}
function run(initial, priority) {
  const startAt = cpu()
  const r = {
    tables: 0,
    high: 0,
    tied: 0,
    empty: 0,
    discards: 0,
    firstHigh: 0,
    firstAdvances: 0,
    reversed: 0,
    raised: 0,
    firstTie: 0,
    bids: [{}, {}],
  }
  const times = []
  for (let k = seed; k < seed + count; k++)
    for (const [index, lots] of orders.entries()) {
      const random = (...tags) => keyed(['opal-cut.1', k, index, ...tags])
      Math.random = random('deal')
      const t = structuredClone(initial)
      if (!priority) delete t.draw.opalPriority
      const { game, pairs } = twelveStage(t)
      const [ids, opposite] = pairs
      const names = ids.map((id) => t.members.find((p) => p.id === id).name)
      const s = start(game, names)
      s.lots = lots.slice()
      prepareTable(t, { s, ids })
      const streams = [random(0), random(1)]
      while (!s.over)
        for (const i of [0, 1]) {
          Math.random = streams[i]
          const begin = cpu()
          const move = bot(s, i)
          times.push(cpu() - begin)
          assert(play(s, i, move))
        }
      resolveTwelve(t, [{ ids, winner: s.winner, score: s.score, observed: s.recalled }, tie(opposite)])
      const { row } = t.draw.rows.at(-1)
      const side = row.tables[0].seeds.indexOf(row.advanced[0])
      const buyer = opalBuyer(s.recalled)
      assert.equal(side, s.winner !== -1 ? s.winner : priority ? Math.max(buyer, 0) : 0)
      r.tables++
      r.high += Number(side === 0)
      r.tied += Number(s.winner === -1)
      r.empty += Number(buyer < 0)
      r.discards += s.recalled.filter(([a, b]) => a === b).length
      r.firstHigh += Number(buyer === 0)
      r.firstAdvances += Number(buyer === side)
      r.reversed += Number(s.winner === -1 && buyer === 1)
      r.raised += Number(s.recalled[0][0] > s.recalled[0][1])
      r.firstTie += Number(s.recalled[0][0] === s.recalled[0][1])
      s.recalled[0].forEach((v, i) => (r.bids[i][v] = (r.bids[i][v] || 0) + 1))
      digest.update(JSON.stringify([priority, k, index, s.recalled, s.score, side]) + '\n')
    }
  times.sort((a, b) => a - b)
  return {
    ...r,
    bidCpuUs: [0.5, 0.95, 0.99, 1].map((p) => times[Math.ceil(p * times.length) - 1]),
    cpuUs: cpu() - startAt,
  }
}
const saved = Math.random
try {
  Math.random = keyed(['opal-cut.1', 'fixture', seed])
  const initial = fixture()
  const rank = run(initial, false)
  console.error('rank', JSON.stringify(rank))
  const first = run(initial, true)
  console.error('first', JSON.stringify(first))
  console.log(JSON.stringify({ seed, count, rank, first, hash: digest.digest('hex') }))
} finally {
  Math.random = saved
}
