// Both spent weights and the running margin are public. One bit per
// unspent weight, with 1 at the low end. The current limit is known,
// while the next limit is independent and uniform on 6 through 11.
import { auctionGame } from '../public/gold.js'

const ranks = [1, 2, 3, 4, 5, 6, 7]
export const hands = Array.from({ length: 128 }, (_, mask) =>
  ranks.filter((k) => mask & (1 << (k - 1))),
)
const total = hands.map((hand) => hand.reduce((x, y) => x + y, 0))
const mask = (hand) => hand.reduce((m, x) => m | (1 << (x - 1)), 0)
export const key = (a, b, d) => (a * 128 + b) * 64 + d + 28
export function gain(x, y, t) {
  if (x === y) return 0
  const heavier = x > y
  const overload = x + y > t
  return heavier !== overload ? x : -y
}
const solve = auctionGame(7)
// Recursion always drops a weight on both sides. One small scratch
// matrix per depth suffices. The solver runs synchronously after fill.
const boards = ranks.map(() => new Float64Array(49))
const maxima = ranks.map(() => new Float64Array(7))
const eps = 1e-11

// Payoffs are the expected sign of the final margin. A pure guarantee is
// preferable when available. Among equal guarantees favour the better
// mean against uniform replies, then the immediate scoring margin.
export function sealed(a, b, d, t, next, policy) {
  const h = hands[a],
    g = hands[b],
    n = h.length
  const board = boards[n - 1],
    high = maxima[n - 1]
  high.fill(-1)
  let low = -2,
    best = 0,
    average = -Infinity,
    instant = -Infinity
  for (let i = 0; i < n; i++) {
    const x = h[i],
      own = a ^ (1 << (x - 1))
    let floor = 1,
      mean = 0,
      now = 0
    for (let j = 0; j < n; j++) {
      const y = g[j],
        delta = gain(x, y, t)
      const value = next(own, b ^ (1 << (y - 1)), d + delta)
      if (!Number.isFinite(value)) return NaN
      board[i * 7 + j] = value
      high[j] = Math.max(high[j], value)
      floor = Math.min(floor, value)
      mean += value
      now += delta
    }
    if (
      floor > low + eps ||
      (floor >= low - eps && (mean > average + eps || (mean >= average - eps && now > instant)))
    ) {
      low = floor
      best = i
      average = mean
      instant = now
    }
  }
  let upper = 1
  for (let j = 0; j < n; j++) upper = Math.min(upper, high[j])
  const value = upper <= low + eps ? (upper + low) * 0.5 : solve(board, n, n, policy)
  if (policy && value <= low + eps) {
    policy.fill(0)
    policy[best] = 1
  }
  return value
}

// Mirror states have opposite values. A player already strictly ahead
// of every remaining weight across the table cannot lose that lead.
export function known(a, b, d) {
  if (!a) return Math.sign(d)
  if (d > total[b]) return 1
  if (d < -total[a]) return -1
  if (a === b && !d) return 0
}
export function continuation(lookup) {
  return function value(a, b, d) {
    const certain = known(a, b, d)
    if (certain !== undefined) return certain
    if (a > b || (a === b && d < 0)) return -lookup(b, a, -d)
    return lookup(a, b, d)
  }
}

export function loadstone(mine, other, margin, limit, read) {
  const n = mine.length
  if (
    !n ||
    n !== other.length ||
    !Number.isInteger(limit) ||
    limit < 6 ||
    limit > 11 ||
    !Number.isInteger(margin) ||
    Math.abs(margin) > 28
  )
    return
  const a = mask(mine),
    b = mask(other)
  if (hands[a]?.length !== n || hands[b]?.length !== n || mine.some((x, i) => hands[a][i] !== x)) return
  const next = continuation((a, b, d) => {
    const k = key(a, b, d)
    if (hands[a].length === 1) {
      const x = hands[a][0],
        y = hands[b][0]
      // Number of limits in 6–11 under which this pair fits.
      const under = Math.max(0, Math.min(6, 12 - x - y))
      return (under * Math.sign(d + gain(x, y, 11)) + (6 - under) * Math.sign(d + gain(x, y, 6))) / 6
    }
    // Store the two-weight endings and the large positions. The only
    // uncached mixed continuations have three weights. A four-weight
    // root can reach at most 16 of them, and each pair of masks is unique.
    if (hands[a].length !== 3) return read(k)
    let sum = 0
    for (let t = 6; t <= 11; t++) sum += sealed(a, b, d, t, next)
    return sum / 6
  })
  const policy = new Float64Array(n)
  if (Number.isFinite(sealed(a, b, margin, limit, next, policy))) return policy
}
