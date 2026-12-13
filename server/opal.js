import { winnerPays } from '../public/auction.js'

// Each colour appears at most three times. Its first, second and third
// jewels earn one, three and five points, so the total is the square of
// its count. Six bits identify every collection and its score.
const tally = Int8Array.from(
  { length: 64 },
  (_, i) => (i >> 4) ** 2 + ((i >> 2) & 3) ** 2 + (i & 3) ** 2,
)
const pack = ([a, b, c]) => a + 4 * b + 16 * c
export function opal(lots, draw = 0) {
  // Values are from the acting seat. A win earns +1, a loss -1.
  // Bounds use the best possible award if one player takes every lot.
  const n = lots.length
  const colors = lots.map((k) => 1 << (2 * k))
  const tail = [...colors, 0]
  for (let j = n - 1; j >= 0; j--) tail[j] += tail[j + 1]
  const memo = Array.from({ length: n }, () => [])
  function value(k, a, b, x, y) {
    const rest = tail[k]
    if (tally[x] > tally[y + rest] || (draw === 1 && tally[x] === tally[y + rest])) return 1
    if (tally[y] > tally[x + rest] || (draw === -1 && tally[y] === tally[x + rest])) return -1
    if (k === n) return draw
    if (k === n - 1)
      return Math.sign(tally[x + (a > b ? rest : 0)] - tally[y + (a < b ? rest : 0)]) || draw
    if (!a && b >= n - k) return Math.sign(tally[x] - tally[y + rest]) || draw
    if (!b && a >= n - k) return Math.sign(tally[x + rest] - tally[y]) || draw
    if (!draw) {
      if (a === b && x === y) return 0
      if (a < b || (a === b && x < y)) return -value(k, b, a, y, x)
    }
    const table = (memo[k][x * 64 + y] ??= new Float64Array(361).fill(NaN))
    const key = a * 19 + b
    if (!Number.isNaN(table[key])) return table[key]
    return (table[key] = solve(k, a, b, x, y))
  }
  function solve(k, a, b, x, y, weights) {
    const next = k + 1
    const lot = colors[k]
    return winnerPays(
      a,
      b,
      value(next, a, b, x, y),
      (i) => value(next, a - i, b, x + lot, y),
      (i) => value(next, a, b - i, x, y + lot),
      weights,
    )
  }
  function policy(a, b, mine, theirs) {
    const weights = new Float64Array(Math.min(a, b + 1) + 1)
    weights[0] = 1
    const expected = solve(0, a, b, pack(mine), pack(theirs), weights)
    return { weights, expected }
  }
  function secure(a, b, mine, theirs, bid, floor) {
    const x = pack(mine),
      y = pack(theirs),
      lot = colors[0]
    // A higher counterbid is worst when the rival pays as little as possible.
    if (bid > 0 && value(1, a - bid, b, x + lot, y) < floor) return false
    if (bid <= b && value(1, a, b, x, y) < floor) return false
    return bid >= b || value(1, a, b - bid - 1, x, y + lot) >= floor
  }
  return { policy, value, secure }
}

// Relabelling colours leaves every continuation unchanged. An untouched
// rail has empty collections and two full budgets, even after discards.
export function railKey(lots, draw) {
  const labels = []
  let n = 1
  for (const color of lots) {
    if (!labels.includes(color)) labels.push(color)
    n = 3 * n + labels.indexOf(color)
  }
  return n * 5 + 2 * (draw + 1)
}

// Before the first purchase, the two purses are full. A buyer gains
// priority, so the value of selling to the rival is the opposite of
// buying at that price. Only a discarded lot keeps the original rank.
const openings = new Map()
export function firstSale(lots, rank) {
  const key = railKey(lots, rank)
  if (openings.has(key)) return openings.get(key)
  const tie = lots.length === 1 ? rank : firstSale(lots.slice(1), rank).expected
  const solver = opal(lots, 1)
  const jewel = 1 << (2 * lots[0])
  const buy = (price) => solver.value(1, 18 - price, 18, jewel, 0)
  const weights = new Float64Array(19)
  weights[0] = 1
  const expected = winnerPays(18, 18, tie, buy, (i) => -buy(i), weights)
  // Only the public order and original rank are cached, at most 1,192
  // small rows including suffixes. Discard the solver and its work here.
  const row = { weights, expected }
  openings.set(key, row)
  return row
}
