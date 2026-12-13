// Offline comparison only. Change the tiebreak on equal jewel points.
// In every variant the higher qualifier keeps any residual tie.
import assert from 'node:assert/strict'
import { winnerPays } from '../public/auction.js'
import { firstSale, opal } from '../server/opal.js'
import { cpu, keyed, options } from './bot-tools.js'

const sets = Array.from({ length: 64 }, (_, i) => [i & 3, (i >> 2) & 3, i >> 4])
const points = sets.map((set) => set.reduce((total, n) => total + n * n, 0))
const sorted = sets.map((set) => [...set].sort().join(''))
function ties() {
  let feasible = 0,
    tied = 0,
    differentSets = 0,
    onyx = 0
  for (let i = 0; i < 64; i++)
    for (let j = 0; j < 64; j++) {
      if (sets[i].some((n, k) => n + sets[j][k] > [3, 3, 2][k])) continue
      feasible++
      if (points[i] !== points[j]) continue
      tied++
      differentSets += Number(sorted[i] !== sorted[j])
      onyx += Number(sets[i][2] !== sets[j][2])
    }
  return { feasible, tied, differentSets, onyx }
}
function compare(lots, rule, draw) {
  const n = lots.length
  const codes = lots.map((v) => 1 << (2 * v))
  const tail = [...codes, 0]
  for (let k = n - 1; k >= 0; k--) tail[k] += tail[k + 1]
  const cash = rule === 'cash'
  const update = (owner, buyer) => (rule === 'first' ? owner || buyer : rule === 'last' ? buyer : 0)
  function final(a, b, x, y, owner) {
    const score = points[x] - points[y]
    if (score) return Math.sign(score)
    if (cash) return Math.sign(a - b) || draw
    if (rule === 'onyx') return Math.sign((x >> 4) - (y >> 4)) || draw
    return owner || draw
  }
  const memo = Array.from({ length: n * 3 }, () => [])
  // With a cash tiebreak more money still admits every cheaper strategy.
  // Work through the last lot, since the winning price can now decide it.
  function value(k, a, b, x, y, owner) {
    if (k === n || (!a && !b)) return final(a, b, x, y, owner)
    const left = tail[k]
    if (points[x] > points[y + left]) return 1
    if (points[y] > points[x + left]) return -1
    if (!a && b >= n - k) return final(0, b - (n - k), x, y + left, update(owner, -1))
    if (!b && a >= n - k) return final(a - (n - k), 0, x + left, y, update(owner, 1))
    if (!cash && k === n - 1) {
      if (a === b) return final(a, b, x, y, owner)
      return final(
        a,
        b,
        x + (a > b ? left : 0),
        y + (a < b ? left : 0),
        update(owner, Math.sign(a - b)),
      )
    }
    const table = (memo[3 * k + 1 + owner][64 * x + y] ??= new Float64Array(361).fill(NaN))
    const key = a * 19 + b
    if (Number.isNaN(table[key])) table[key] = solve(k, a, b, x, y, owner)
    return table[key]
  }
  function solve(k, a, b, x, y, owner, weights) {
    const lot = codes[k]
    return winnerPays(
      a,
      b,
      value(k + 1, a, b, x, y, owner),
      (i) => value(k + 1, a - i, b, x + lot, y, update(owner, 1)),
      (i) => value(k + 1, a, b - i, x, y + lot, update(owner, -1)),
      weights,
    )
  }
  // Along the all-discard path both purses and collections stay fresh.
  const untouched = codes.map((_, k) => {
    const weights = new Float64Array(19)
    weights[0] = 1
    const expected = solve(k, 18, 18, 0, 0, 0, weights)
    if (args.verify && rule === 'first') {
      // Expand all pure counterbids against each live mixture. The
      // reference tree tracks the buyer even after a purchase.
      const tie = value(k + 1, 18, 18, 0, 0, 0)
      const win = [0]
      const lose = [0]
      for (let i = 1; i <= 18; i++) {
        win[i] = value(k + 1, 18 - i, 18, codes[k], 0, 1)
        lose[i] = value(k + 1, 18, 18 - i, 0, codes[k], -1)
      }
      for (const colors of [lots, lots.map((x) => (x === 2 ? 2 : 1 - x))]) {
        const live = firstSale(colors.slice(k), draw)
        assert(Math.abs(expected - live.expected) < 1e-9)
        assert(live.weights.every((p) => p >= 0))
        assert(Math.abs(live.weights.reduce((a, b) => a + b) - 1) < 1e-9)
        for (let j = 0; j <= 18; j++) {
          const gain = live.weights.reduce(
            (sum, p, i) => sum + p * (i === j ? tie : i > j ? win[i] : lose[j]),
            0,
          )
          assert(gain >= expected - 1e-9)
        }
      }
    }
    return { expected, weights }
  })
  return untouched
}

// Amber and jade are interchangeable for every rule in this study.
const rails = []
function make(lots, left) {
  if (lots.length === 8 && lots.indexOf(0) < lots.indexOf(1)) rails.push(lots)
  for (let k = 0; k < 3; k++)
    if (left[k]) {
      left[k]--
      make([...lots, k], left)
      left[k]++
    }
}
make([], [3, 3, 2])
assert.equal(rails.length, 280)
const args = options()
const count = Number(args.count || 280)
assert(Number.isInteger(count) && count > 0 && count <= 280)
const rng = keyed(['opal-ties.1'])
for (let k = rails.length - 1; k > 0; k--) {
  const j = Math.floor(rng() * (k + 1))
  ;[rails[k], rails[j]] = [rails[j], rails[k]]
}
const result = { count, collections: ties() }
const rules = ['first', 'last', 'cash', 'onyx', 'seed']
for (const rule of args.verify === 'first' ? ['first'] : rules) {
  let sum = 0,
    low = 1,
    high = 0,
    fixed = 0,
    meanBid = 0,
    firstTie = 0,
    initialDiscards = 0,
    empty = 0
  const begin = cpu()
  for (const lots of rails.slice(0, count)) {
    const protectedSeat = compare(lots, rule, 1)
    const { expected, weights } = protectedSeat[0]
    const share = (1 + expected) / 2
    const challenger = compare(lots, rule, -1)
    let discards = 1
    for (let k = 0; k < lots.length; k++) {
      const a = protectedSeat[k],
        b = challenger[k]
      assert(Math.abs(a.expected + b.expected) < 1e-9)
      discards *= a.weights.reduce((s, p, i) => s + p * b.weights[i], 0)
      if (!k) firstTie += discards
      initialDiscards += discards
    }
    empty += discards
    if (args.verify && rule === 'seed') {
      const production = opal(lots, 1).policy(18, 18, [0, 0, 0], [0, 0, 0])
      assert(Math.abs(production.expected - expected) < 1e-9)
    }
    low = Math.min(low, share)
    high = Math.max(high, share)
    sum += share
    fixed += Number(weights.some((p) => p === 1))
    meanBid += weights.reduce((s, p, k) => s + p * k, 0)
  }
  result[rule] = {
    mean: sum / count,
    low,
    high,
    fixed,
    meanBid: meanBid / count,
    firstTie: firstTie / count,
    initialDiscards: initialDiscards / count,
    empty: empty / count,
    cpuUs: cpu() - begin,
  }
  console.error(rule, JSON.stringify(result[rule]))
}
console.log(JSON.stringify(result))
