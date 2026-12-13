import {
  stackPosition,
  stackAfter,
  stackReplies,
  stackThreats,
  bitIndex,
  stackOptions,
} from '../public/high-ground.js'
import { ids, tiles, choose, best, range, sum } from './bots-common.js'

// Four base-five digits count both sides' visible and locked tops.
// A permanent rival top takes that line out of consideration.
const strength = Int32Array.from(range(625), (n) => {
  const a = n % 5,
    b = Math.floor(n / 5) % 5,
    x = Math.floor(n / 25) % 5,
    y = Math.floor(n / 125)
  const reward = [0, 3, 32, 250, 1e7]
  return (y ? 0 : reward[a] + x * 13) - (x ? 0 : reward[b] + y * 13)
})

// Repeated openings share move scores only. The actual tie draw is
// made afresh on every turn. The key uses public positions and legal
// moves, including which stack is currently protected.
const cache = new Map()
const pickMove = (moves) => best(moves, (m) => m.value).k
export function highGround(v, { rows, lines }, depth, extension) {
  const cells = tiles(v),
    legal = ids(v),
    guard = v.stackGuard || 0
  const tactics = stackOptions(cells, v.seat, legal, guard)
  const wins = tactics.filter((q) => q.win)
  if (wins.length) return choose(wins).k
  const mates = tactics.filter((q) => q.forced)
  if (mates.length) return choose(mates).k
  const p = stackPosition(cells, v.seat)
  const moves = legal.reduce((mask, k) => mask | (1 << k), 0)
  const cacheKey =
    depth >= 5 && v.round <= 4
      ? [p.ours, p.theirs, p.twos, p.locked, moves, guard, depth, extension].join('/')
      : null
  if (cacheKey && cache.has(cacheKey)) return pickMove(cache.get(cacheKey))
  const candidates = []
  const counts = rows.map((row) =>
    sum(
      row.map((k) => {
        const bit = 1 << k
        return (bit & p.ours ? 1 : bit & p.theirs ? 5 : 0) * (bit & p.locked ? 26 : 1)
      }),
    ),
  )
  function change(k, by) {
    const indices = lines[k]
    for (let i = 0; i < indices.length; i++) counts[indices[i]] += by
  }
  function gain(k, by) {
    let total = 0
    const indices = lines[k]
    for (let i = 0; i < indices.length; i++) {
      const j = indices[i]
      const old = counts[j]
      total += strength[old + by] - strength[old]
    }
    return total
  }
  // Reuse a small ordered list at each depth. A complete sort of all
  // 25 squares would leave most of the work unused at a quiet node.
  const scratch = Array.from({ length: depth + extension + 1 }, () => ({
    scores: new Int32Array(8),
    squares: new Int8Array(8),
    delta: new Int16Array(8),
  }))
  function search(state, options, sign, left, extra, value, low, high, root) {
    if (!options) return 0
    const { ours, theirs, twos, locked } = state
    const { win, safe, forced } = stackThreats(ours, theirs, locked, options, guard)
    if (win) return 1e7 + left + extra
    if (!safe) return -(1e7 + left + extra - 1)
    if (!left && (!forced || !extra)) return value
    const { scores, squares, delta } = scratch[left + extra]
    const width = root ? 8 : 4
    let size = 0
    for (let pool = safe; pool; pool &= pool - 1) {
      const bit = pool & -pool
      const k = bitIndex(bit)
      const by =
        (sign === 1 ? 1 : 5) * (bit & twos ? 26 : 1) - (bit & theirs ? (sign === 1 ? 5 : 1) : 0)
      const score = sign * gain(k, by)
      if (size === width && score <= scores[width - 1]) continue
      let r = size < width ? size++ : width - 1
      while (r && scores[r - 1] < score) {
        scores[r] = scores[r - 1]
        squares[r] = squares[r - 1]
        delta[r] = delta[r - 1]
        r--
      }
      scores[r] = score
      squares[r] = k
      delta[r] = by
    }
    let best = -Infinity
    // When defending, the intersection of four-cell lines contains
    // at most four choices. Never trim a forced reply. In quiet positions
    // explore the eight best-looking root moves and four at later nodes.
    for (let j = 0; j < size; j++) {
      const k = squares[j],
        bit = 1 << k,
        by = delta[j],
        score = scores[j]
      const next = stackAfter(state, bit)
      change(k, by)
      const result = -search(
        next,
        stackReplies(next, bit, guard),
        -sign,
        left ? left - 1 : 0,
        left ? extra : extra - 1,
        -value - score,
        -high,
        -low,
        false,
      )
      change(k, -by)
      if (root) candidates.push({ k, value: result })
      best = Math.max(best, result)
      low = Math.max(low, best)
      if (low > high) break
    }
    return best
  }
  search(p, moves, 1, depth, extension, sum(counts.map((x) => strength[x])), -Infinity, Infinity, true)
  if (!candidates.length) return choose(legal)
  if (cacheKey) {
    if (cache.size >= 256) cache.delete(cache.keys().next().value)
    cache.set(cacheKey, candidates)
  }
  return pickMove(candidates)
}
