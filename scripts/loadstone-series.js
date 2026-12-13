// Isolate the first leg. The next two results are explicit assumptions.
// All scores and stopping rules are applied in the higher qualifier's frame.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { clinched, editions } from '../public/programme.js'
import { key, hands, sealed, loadstone } from '../server/loadstone.js'
import { valueAt } from '../server/loadstone-book.js'
import { solve, unpack } from './loadstone-book.js'

export const scenarios = [
  { name: 'decisive', second: [-1, 1], third: [-1, 1] },
  { name: 'thirds', second: [-1, 0, 1], third: [-1, 0, 1] },
  { name: 'behind', second: [-1], third: [0] },
]
export function higherWins(outcomes) {
  const board = [
    { seed: 1, points: 0 },
    { seed: 2, points: 0 },
  ]
  for (const [index, w] of outcomes.entries()) {
    board[0].points += 1 + w
    board[1].points += 1 - w
    const champion = clinched(board, index + 1)
    if (champion) return champion === 1
  }
  throw Error('No champion')
}
export function stakes({ name, second, third }) {
  // Count all equally weighted continuations. If the series ends after
  // two legs, every hypothetical third leg has the same result.
  const out = [-1, 0, 1].map((first) => {
    let wins = 0
    for (const x of second) for (const y of third) wins += Number(higherWins([first, x, y]))
    return wins / (second.length * third.length)
  })
  const [lose, draw, win] = out
  assert(lose <= draw && draw <= win && win > lose)
  return { name, lose, draw, win, price: (draw - lose) / (win - lose) }
}

const numbers = (a) => Array.from(a, (x) => +x.toFixed(10))
const score = (x) => (x + 1) / 2
const root = key(127, 127, 0)
const ending = key(96, 24, -1) // 6,7 against 4,5 while one behind
const table = () => new Float64Array(1 << 20).fill(NaN)
function resident(h, g, d, t) {
  const p = loadstone(h, g, d, t, valueAt)
  let total = 0
  for (const x of p) total += x
  assert(Math.abs(total - 1) < 1e-8)
  for (let i = 0; i < p.length; i++) p[i] /= total
  return p
}
function study(keys, scenario) {
  const cost = stakes(scenario)
  const { win, lose, price } = cost
  const title = (x) => lose + (win - lose) * score(x)
  // The low qualifier's objective is the negative of the high one's.
  // Do not use the ordinary book's shortcut for two identical hands.
  const opt = table(),
    high = table(),
    low = table()
  for (const k of keys[0]) {
    const d = unpack(k)[2]
    opt[k] = high[k] = low[k] = d ? Math.sign(d) : 2 * price - 1
  }
  const opening = []
  let example,
    states = 0,
    worstGap = 0
  const read = (a, b, d) => opt[key(a, b, d)]
  const other = (a, b, d) => -opt[key(b, a, -d)]
  const p = new Float64Array(7),
    q = new Float64Array(7)
  const columns = new Float64Array(7),
    rows = new Float64Array(7)
  const vsHigh = new Float64Array(7),
    vsLow = new Float64Array(7)
  for (let n = 1; n <= 7; n++)
    for (const id of keys[n]) {
      const [a, b, d] = unpack(id),
        h = hands[a],
        g = hands[b]
      let total = 0,
        lastHigh = 0,
        lastLow = 0
      for (let t = 6; t <= 11; t++) {
        states++
        const v = sealed(a, b, d, t, read, p)
        const dual = sealed(b, a, -d, t, other, q)
        assert(Math.abs(v + dual) < 1e-8)
        const ordinary = resident(h, g, d, t)
        const rival = resident(g, h, -d, t)
        columns.fill(0)
        rows.fill(0)
        vsHigh.fill(0)
        vsLow.fill(0)
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const x = h[i],
              y = g[j]
            const delta = x === y ? 0 : x + y > t ? (x < y ? x : -y) : x > y ? x : -y
            const child = key(a - 2 ** (x - 1), b - 2 ** (y - 1), d + delta)
            rows[i] += q[j] * opt[child]
            columns[j] += p[i] * opt[child]
            // An informed rival chooses a reply before learning the sample.
            vsHigh[j] += ordinary[i] * high[child]
            vsLow[i] += rival[j] * low[child]
          }
        let floor = 1,
          ceiling = -1,
          worstHigh = 1,
          worstLow = -1
        for (let i = 0; i < n; i++) {
          floor = Math.min(floor, columns[i])
          ceiling = Math.max(ceiling, rows[i])
          worstHigh = Math.min(worstHigh, vsHigh[i])
          worstLow = Math.max(worstLow, vsLow[i])
        }
        worstGap = Math.max(worstGap, ceiling - floor)
        assert(floor >= v - 1e-8 && ceiling <= v + 1e-8)
        total += v
        lastHigh += worstHigh
        lastLow += worstLow
        if (id === root || (id === ending && t === 11)) {
          const result = {
            limit: t,
            higher: numbers(p.slice(0, n)),
            lower: numbers(q.slice(0, n)),
            title: title(v),
            titleIfHighOrdinary: title(worstHigh),
            titleIfLowOrdinary: title(worstLow),
          }
          if (id === root) opening.push(result)
          else example = result
        }
      }
      opt[id] = total / 6
      high[id] = lastHigh / 6
      low[id] = lastLow / 6
      assert(high[id] <= opt[id] + 1e-8 && opt[id] <= low[id] + 1e-8)
    }
  return {
    cost,
    states,
    worstGap,
    title: title(opt[root]),
    titleIfHighOrdinary: title(high[root]),
    titleIfLowOrdinary: title(low[root]),
    example,
    opening,
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.deepEqual(editions[2].finals, ['weights', 'bingo', 'gems'])
  const { keys } = solve()
  const reports = scenarios.map((s) => study(keys, s))
  console.log(JSON.stringify(reports, (_, x) => (typeof x === 'number' ? +x.toPrecision(10) : x), 2))
}
