// Offline challenger for four-player Crown & Ash. All inputs are public
// prize orders, exposed ranks, the acting hand and the visible scoreboard.
import assert from 'node:assert/strict'

const prizes = [-4, -2, 1, 2, 3, 4, 5]
export function prizeOrder(strip) {
  return strip.map(({ text }) => {
    const prize = Number(text.slice(2)) * (text.startsWith('♨') ? -1 : 1)
    const k = prizes.indexOf(prize)
    assert(k >= 0)
    return k
  })
}
export function exposedOrder(rail, previous, seat) {
  const result = Array(7).fill(0)
  for (let k = 0; k < previous.length; k++) result[rail[k]] = previous[k][seat]
  return result
}

// Three bits per rank, with zero meaning the prize is still on the rail.
const pack = (row) => row.reduce((key, rank, k) => key | (rank << (3 * k)), 0)
export const rankAt = (key, k) => (key >> (3 * k)) & 7
const masks = Array.from({ length: 128 }, (_, m) => pack(prizes.map((_, i) => (m & (1 << i) ? 7 : 0))))
const size = Array.from({ length: 128 }, (_, m) => prizes.filter((_, i) => m & (1 << i)).length)

// Preserve every feasible assignment. Fill future holes in prize order
// with unused ranks from the past, again in prize order. Reversing the
// chronology of spent cards at the same prizes leaves these repairs
// unchanged. Only the evidence weights respond to that reversal.
function conform(template, observed, spent) {
  if (!spent) return template
  let result = 0
  let cursor = 0
  for (let j = 0; j < observed.length; j++) {
    let card = observed[j]
    if (!card) {
      card = rankAt(template, j)
      if (spent & (1 << card)) {
        while (cursor < 7 && (!observed[cursor] || spent & (1 << rankAt(template, cursor)))) cursor++
        assert(cursor < 7)
        card = rankAt(template, cursor++)
      }
    }
    result |= card << (3 * j)
  }
  return result
}

// A remembered allocation receives weight (1+b)^m if m of its ranks
// match the observed rival. Expand the power as a sum over matching
// subsets. The empty subset always retains the entire training pool.
// b=0 is the paired control. It respects depleted hands but learns no
// relative likelihood from which card went to which prize.
export function replayPool(records) {
  assert(records.length)
  const index = new Map()
  for (const row of records) {
    assert([...row].sort().join('') === '1234567')
    const key = pack(row)
    for (const subset of masks) {
      const prefix = key & subset
      if (!index.has(prefix)) index.set(prefix, [])
      index.get(prefix).push(key)
    }
  }
  return function forecast(observed, b) {
    const key = pack(observed)
    const spent = observed.reduce((m, r) => (r ? m | (1 << r) : m), 0)
    const seen = b ? observed.reduce((m, r, i) => (r ? m | (1 << i) : m), 0) : 0
    const buckets = []
    let total = 0
    for (let m = seen; ; m = (m - 1) & seen) {
      const pool = index.get(key & masks[m])
      if (pool) {
        const scale = b ** size[m]
        total += pool.length * scale
        buckets.push({ pool, scale })
      }
      if (!m) break
    }
    return (roll) => {
      let u = roll * total
      for (const { pool, scale } of buckets) {
        if (u < pool.length * scale) return conform(pool[Math.floor(u / scale)], observed, spent)
        u -= pool.length * scale
      }
      throw Error('Bad schedule sample')
    }
  }
}

const plans = [[[]]]
for (let m = 1; m < 128; m++) {
  plans[m] = []
  for (let j = 0; j < 7; j++) {
    if (!(m & (1 << j))) continue
    for (const tail of plans[m ^ (1 << j)]) plans[m].push([j + 1, ...tail])
  }
}
const actors = [0, 1, 2, 3]
const shift = (seat) => 1 << (6 * seat)

// Each of the four scores is at most 21. Pack their nonnegative totals
// six bits apart. Each prize then needs a single integer addition.
// Return the actual opening pieces with the resident's sole-win bonus.
export function payoff(score, seat) {
  const mine = (score >> (6 * seat)) & 63
  let pieces = 0
  for (let i = 0; i < 4; i++) {
    if (i === seat) continue
    pieces += 1 + Math.sign(mine - ((score >> (6 * i)) & 63))
  }
  return pieces + (pieces === 6 ? 0.4 : 0)
}

function quote(rail, hand, seat, score, rivals, forecast, samples, rng) {
  const mask = hand.reduce((bits, r) => bits | (1 << (r - 1)), 0)
  const options = plans[mask]
  const totals = new Float64Array(options.length)
  const awards = new Int32Array(8 * rail.length)
  const start = score.reduce((sum, n, i) => sum + n * shift(i), 0)
  for (let trial = 0; trial < samples; trial++) {
    const rivalPlans = forecast.map((predict) => predict(rng()))
    for (let j = 0; j < rail.length; j++) {
      const slot = rail[j]
      const pot = prizes[slot]
      const value = Math.abs(pot)
      let best = 0,
        winner = -1
      for (let i = 0; i < 3; i++) {
        const rank = rankAt(rivalPlans[i], slot)
        const strength = pot > 0 ? rank : 8 - rank
        if (strength > best) {
          best = strength
          winner = rivals[i]
        } else if (strength === best) winner = -1
      }
      for (let k = 1; k <= 7; k++) {
        const strength = pot > 0 ? k : 8 - k
        const who = strength > best ? seat : strength === best ? -1 : winner
        awards[8 * j + k] = who < 0 ? 0 : value * shift(who)
      }
    }
    for (let i = 0; i < options.length; i++) {
      let result = start
      const plan = options[i]
      for (let j = 0; j < plan.length; j++) result += awards[8 * j + plan[j]]
      totals[i] += payoff(result, seat)
    }
  }
  const bids = new Float64Array(8)
  for (let i = 0; i < options.length; i++)
    bids[options[i][0]] += Math.exp((totals[i] / samples - 6.4) / 0.23)
  return bids
}

export function reply(pool, trainRoll) {
  const all = [1, 2, 3, 4, 5, 6, 7]
  const prior = pool(Array(7).fill(0), 0)
  // The first prize is always +3. Because every remaining assignment
  // is rated, reordering the other six columns makes no difference.
  const opening = quote(
    [4, 0, 1, 2, 3, 5, 6],
    all,
    0,
    [0, 0, 0, 0],
    [1, 2, 3],
    [prior, prior, prior],
    384,
    trainRoll,
  )
  return function choose(v, previous, b, rng) {
    if (v.hand.length === 1) return String(v.hand[0])
    let bids = opening
    if (previous.length) {
      const rail = prizeOrder(v.strip)
      const rivals = actors.filter((i) => i !== v.seat)
      const forecasts = rivals.map((i) => pool(exposedOrder(rail, previous, i), b))
      bids = quote(
        rail.slice(previous.length),
        v.hand,
        v.seat,
        v.score,
        rivals,
        forecasts,
        v.hand.length === 6 ? 24 : 64,
        rng,
      )
    }
    let u = rng() * bids.reduce((a, x) => a + x, 0)
    for (const r of v.hand) {
      u -= bids[r]
      if (u < 0) return String(r)
    }
    return String(v.hand.at(-1))
  }
}
