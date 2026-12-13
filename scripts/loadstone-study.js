// Full finite-state check. The opponent sees the state and our policy,
// then picks its best response before learning which move we sampled.
// Exact ties count as half a point. Never sample a future load limit.
import assert from 'node:assert/strict'
import { key, hands, sealed, loadstone } from '../server/loadstone.js'
import { valueAt } from '../server/loadstone-book.js'
import { rankPayoffs } from '../server/bots-duels.js'
import { mixture } from '../server/bots-mix.js'
import { solve, unpack } from './loadstone-book.js'

const { keys, values, lookup, ids } = solve()
const scalar = () => new Float64Array(1 << 20).fill(NaN)
const chance = (x) => (1 + x) / 2
const book = scalar(),
  old = scalar(),
  vsOld = scalar(),
  vsHouse = scalar(),
  draw = scalar(),
  mix = scalar()
const short = scalar(),
  wasHouse = scalar(),
  wasDraw = scalar()
for (const id of keys[0]) {
  book[id] = old[id] = vsOld[id] = vsHouse[id] = wasHouse[id] = values[id]
  draw[id] = wasDraw[id] = Number(!values[id])
  mix[id] = 0
}
const limits = [6, 7, 8, 9, 10, 11]
const report = {
  states: keys.map((set) => set.size),
  stored: ids.length,
  limits: 0,
  mixed: 0,
  substantial: 0,
  worstGap: 0,
  worstLoss: 0,
  worstLimitLoss: 0,
  maximumError: 0,
  openings: [],
}
const before = new Map(),
  house = new Map()
function ordinary(h, g, t, expert) {
  const cache = expert ? before : house
  const id = (h * 128 + g) * 6 + t
  let p = cache.get(id)
  if (!p) cache.set(id, (p = mixture(rankPayoffs(hands[h], hands[g], 0, t, expert)).policy))
  return p
}
function normalized(row) {
  let total = 0
  for (const x of row) {
    assert(x >= 0)
    total += x
  }
  assert(Math.abs(total - 1) < 1e-8)
  return row.map((x) => x / total)
}
const points = (arr) => Array.from(arr, (x) => +x.toFixed(10))
const profile = (a, b, d, t, read) => {
  const p = new Float64Array(hands[a].length)
  const v = sealed(a, b, d, t, read, p)
  assert(Number.isFinite(v))
  return { v, p: normalized(p) }
}
for (let n = 1; n <= 7; n++) {
  if (process.argv.includes('--progress'))
    console.error('Checking', keys[n].size, 'positions with', n, 'weights per seat')
  for (const id of keys[n]) {
    const [a, b, d] = unpack(id)
    const h = hands[a],
      g = hands[b]
    let risk = 0,
      baseline = 0,
      matchOld = 0,
      matchHouse = 0,
      ties = 0,
      randomized = 0,
      minor = 0,
      earlyHouse = 0,
      earlyTies = 0
    for (const t of limits) {
      report.limits++
      // Independent wording of the resolution, with the full continuation
      // arrays in both orientations. A strict excess gives the lighter side
      // its own weight. At equality the heavier still wins.
      const next = h.map((x) =>
        g.map((y) => {
          const score = x === y ? 0 : x + y > t ? (x < y ? x : -y) : x > y ? x : -y
          return key(a - 2 ** (x - 1), b - 2 ** (y - 1), d + score)
        }),
      )
      const { v, p: left } = profile(a, b, d, t, lookup)
      const { p: right } = profile(b, a, -d, t, lookup)
      // Re-run the actual resident from both seats, including the
      // bounded three-weight continuation and the quantized book.
      const p = normalized(loadstone(h, g, d, t, valueAt))
      const q = normalized(loadstone(g, h, -d, t, valueAt))
      const spread = p.filter((x) => x > 1e-9).length > 1
      const several = p.filter((x) => x >= 0.05).length > 1
      report.mixed += Number(spread)
      report.substantial += Number(several)
      randomized += Number(several)
      // The former policy used its margin only for the last three
      // weights. Reuse each two-weight estimate with 32 regret updates.
      // Compare the cached version with the original recursion as well.
      let earlier, peer
      if (n === 1) earlier = peer = [1]
      else if (n === 2) {
        const payoff = rankPayoffs(h, g, d, t, true)
        minor += mixture(payoff, 32).value
        earlier = mixture(payoff).policy
        peer = mixture(rankPayoffs(g, h, -d, t, true)).policy
      } else if (n === 3) {
        const payoff = next.map((row) => row.map((k) => short[k]))
        if (id % 157 === 0) assert.deepEqual(payoff, rankPayoffs(h, g, d, t, true))
        earlier = mixture(payoff).policy
        const other = g.map((_, j) =>
          h.map((_, i) => {
            const [x, y, e] = unpack(next[i][j])
            return short[key(y, x, -e)]
          }),
        )
        if (id % 157 === 0) assert.deepEqual(other, rankPayoffs(g, h, -d, t, true))
        peer = mixture(other).policy
      } else {
        earlier = ordinary(a, b, t, true)
        peer = ordinary(b, a, t, true)
      }
      const previous = normalized(earlier),
        rival = normalized(peer)
      const light = n === 1 ? [1] : normalized(ordinary(a, b, t, false))
      const otherLight = n === 1 ? [1] : normalized(ordinary(b, a, t, false))
      const upper = new Float64Array(n),
        lower = new Float64Array(n)
      const bound = new Float64Array(n),
        prior = new Float64Array(n),
        first = new Float64Array(n)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const k = next[i][j]
          const cell = values[k]
          upper[i] += right[j] * cell
          lower[j] += left[i] * cell
          bound[j] += p[i] * book[k]
          prior[j] += previous[i] * old[k]
          first[j] += previous[i] * cell
          matchOld += previous[i] * q[j] * vsOld[k]
          matchHouse += light[i] * q[j] * vsHouse[k]
          ties += p[i] * q[j] * draw[k]
          earlyTies += previous[i] * rival[j] * wasDraw[k]
          earlyHouse += previous[i] * otherLight[j] * wasHouse[k]
          randomized += p[i] * q[j] * mix[k]
        }
      report.worstGap = Math.max(report.worstGap, Math.max(...upper) - Math.min(...lower))
      report.maximumError = Math.max(
        report.maximumError,
        Math.max(...upper) - v,
        v - Math.min(...lower),
      )
      report.worstLimitLoss = Math.max(report.worstLimitLoss, v - Math.min(...bound))
      risk += Math.min(...bound)
      baseline += Math.min(...prior)
      if (n === 7) {
        report.openings.push({
          limit: t,
          expert: points(p),
          earlier: points(previous),
          counter: first.indexOf(Math.min(...first)) + 1,
          afterOne: chance(Math.min(...first)),
          earlierGuarantee: chance(Math.min(...prior)),
          expertGuarantee: chance(Math.min(...bound)),
          points: next.map((row) => points(row.map((k) => chance(values[k])))),
        })
      }
    }
    if (n === 2) short[id] = minor / 6
    book[id] = risk / 6
    old[id] = baseline / 6
    vsOld[id] = matchOld / 6
    vsHouse[id] = matchHouse / 6
    draw[id] = ties / 6
    wasDraw[id] = earlyTies / 6
    wasHouse[id] = earlyHouse / 6
    mix[id] = randomized / 6
    report.worstLoss = Math.max(report.worstLoss, values[id] - book[id])
  }
}
const root = key(127, 127, 0)
report.fromStart = {
  expert: chance(book[root]),
  earlier: chance(old[root]),
  againstEarlier: chance(-vsOld[root]),
  againstHouse: chance(-vsHouse[root]),
  earlierAgainstHouse: chance(wasHouse[root]),
  earlierDraw: wasDraw[root],
  draw: draw[root],
  substantialTurns: mix[root],
}
assert(
  report.worstGap < 1e-8 &&
    report.maximumError < 1e-8 &&
    report.worstLoss < 1e-7 &&
    report.worstLimitLoss < 1e-7,
)
assert(report.fromStart.expert >= 0.5 - 1e-8 && report.fromStart.earlier < 0.5)
console.log(JSON.stringify(report, (_, x) => (typeof x === 'number' ? +x.toPrecision(10) : x), 2))
