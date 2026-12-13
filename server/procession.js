// A shuffled remainder gives the same expected match result against
// every rival order. Exploit an opening streak with a bounded cost if
// the next rank breaks it. No history persists outside the public play.
import { auctionGame } from '../public/gold.js'

export const firstRisk = 0.02
export const maxRisk = 0.2
const solve = auctionGame(6)
const ranks = [1, 2, 3, 4, 5, 6, 7, 8]
const uniform = (n) => new Float64Array(n).fill(1 / n)
const score = (x, y) => (x === y ? 0 : Math.sign(x - y) * (Math.abs(x - y) === 1 ? -3 : 2))

// Each pairing appears once among at most 6! permutations. Its result
// contributes to each possible first pair in that permutation.
function pairings(mine, other, lead) {
  const n = mine.length
  const total = new Float64Array(n * n)
  const delta = new Int8Array(n * n)
  const order = new Int8Array(n)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) delta[n * i + j] = score(mine[i], other[j])
  let points = 0,
    ways = 0
  function visit(i, left, margin) {
    if (i === n) {
      const result = (Math.sign(margin) + 1) / 2
      points += result
      ways++
      for (let k = 0; k < n; k++) total[k * n + order[k]] += result
      return
    }
    for (let j = 0; j < n; j++)
      if (left & (1 << j)) {
        order[i] = j
        visit(i + 1, left ^ (1 << j), margin + delta[i * n + j])
      }
  }
  visit(0, (1 << n) - 1, lead)
  for (let i = 0; i < total.length; i++) total[i] /= ways / n
  return { table: total, fair: points / ways }
}

// Find the highest attainable return against the forecast while keeping
// every other reply within the allowance. Subtract the desired return
// from each column. A nonnegative value means all constraints can hold.
export function streak(mine, other, lead, predicted, risk) {
  const n = mine.length
  const { table, fair } = pairings(mine, other, lead)
  const policy = uniform(n)
  if (fair === 0 || fair === 1 || risk <= 0) return { policy, earned: 0 }
  const board = new Float64Array(36),
    candidate = new Float64Array(n)
  let low = fair,
    high = fair
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) board[6 * i + j] = table[n * i + j] - Math.max(0, fair - risk)
    high = Math.max(high, table[n * i + predicted])
  }
  for (let pass = 0; pass < 26 && high - low > 1e-9; pass++) {
    const mid = (low + high) / 2
    for (let i = 0; i < n; i++) board[6 * i + predicted] = table[n * i + predicted] - mid
    if (solve(board, n, n, candidate) >= 0) {
      low = mid
      policy.set(candidate)
    } else high = mid
  }
  const total = policy.reduce((a, b) => a + b, 0)
  for (let i = 0; i < n; i++) policy[i] /= total
  let least = fair,
    expected = fair
  for (let j = 0; j < n; j++) {
    let value = 0
    for (let i = 0; i < n; i++) value += policy[i] * table[n * i + j]
    least = Math.min(least, value)
    if (j === predicted) expected = value
  }
  // Roundoff can put a tight constraint just outside its intended bound.
  if (!(expected > fair + 1e-10)) return { policy: uniform(n), earned: 0 }
  const scale = fair - least > risk ? risk / (fair - least) : 1
  if (scale < 1) for (let i = 0; i < n; i++) policy[i] = scale * policy[i] + (1 - scale) / n
  return { policy, earned: (expected - fair) * scale }
}

export function procession(mine, other, lead, ours, theirs) {
  const n = mine.length
  if (n !== other.length || n + ours.length !== 8 || ours.length !== theirs.length) return
  if (theirs.length < 2 || n < 2) return uniform(n)
  const rising = theirs.every((x, i) => x === i + 1)
  if (!rising && !theirs.every((x, i) => x === 8 - i)) return uniform(n)
  // Recompute earlier forecasts from resolved ranks. Only the expected
  // advantage of a correct prediction can increase the next allowance.
  const left = ranks.slice(),
    right = ranks.slice()
  let d = 0,
    risk = firstRisk
  for (let i = 0; i < theirs.length; i++) {
    const own = left.indexOf(ours[i]),
      rival = right.indexOf(theirs[i])
    if (own < 0 || rival < 0) return
    if (i >= 2) {
      const { earned } = streak(left, right, d, rival, risk)
      risk = Math.min(maxRisk, risk + earned)
    }
    left.splice(own, 1)
    right.splice(rival, 1)
    d += score(ours[i], theirs[i])
  }
  if (d !== lead || left.some((x, i) => x !== mine[i] || right[i] !== other[i])) return
  return streak(left, right, d, rising ? 0 : n - 1, risk).policy
}
