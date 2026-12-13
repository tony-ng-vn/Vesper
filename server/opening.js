import { crownPlace } from '../public/programme.js'
import { crownWinner } from '../public/scoring.js'
import { sample } from './bots-mix.js'

// Four-way opening of the Twelve. One rank must be used at each prize,
// even on prizes we would rather pass. Give each complete allocation a
// weight proportional to exp(expected score / temperature). A subset DP
// sums the weights of all 7! schedules, with no independent double spending.
const seats = [0, 1, 2, 3]
const cards = [1, 2, 3, 4, 5, 6, 7]
const indices = cards.map((_, i) => i)
const masks = Array.from({ length: 128 }, (_, m) => indices.filter((i) => m & (1 << i)))
const blank = () => new Float64Array(8)
function allocate(hand, bids, full) {
  const n = hand.length,
    limit = (1 << n) - 1
  const suffix = new Float64Array(limit + 1)
  suffix[0] = 1
  for (let m = 1; m <= limit; m++) {
    const row = bids[n - masks[m].length]
    for (const k of masks[m]) suffix[m] += row[hand[k]] * suffix[m ^ (1 << k)]
  }
  if (!full) return hand[sample(hand.map((r, k) => bids[0][r] * suffix[limit ^ (1 << k)]))]
  // Forward probabilities over the same subsets give the marginals
  // for every prize, including ones the opponents have yet to reach.
  const mix = hand.map(blank)
  const p = new Float64Array(limit + 1)
  p[limit] = 1
  for (let m = limit; m > 0; m--) {
    const j = n - masks[m].length
    for (const k of masks[m]) {
      const r = hand[k],
        left = m ^ (1 << k)
      const mass = (p[m] * bids[j][r] * suffix[left]) / suffix[m]
      p[left] += mass
      mix[j][r] += mass
    }
  }
  return mix
}

// Ascend in order of winning strength. A bid wins only if it beats
// everyone. Matching a lone high bid also prevents a rival from scoring.
function prices(prizes, opponents, denial, urgency, temperature) {
  return prizes.map((pot, j) => {
    const row = blank()
    const [x, y, z] = opponents.map((q) => q[j])
    let a = 0,
      b = 0,
      c = 0,
      blocked = 0
    const scale = (Math.abs(pot) * (j ? 1 : urgency)) / temperature
    for (const rank of cards) {
      const r = pot > 0 ? rank : 8 - rank
      blocked += x[r] * b * c * denial[0] + y[r] * a * c * denial[1] + z[r] * a * b * denial[2]
      row[r] = Math.exp((a * b * c + blocked) * scale)
      a += x[r]
      b += y[r]
      c += z[r]
    }
    return row
  })
}

// Start from an exchangeable pool of ranks. Iterate damped, mixed best
// replies to find which prizes are likely to attract competition. This is
// a forecast, not an equilibrium certificate. The cache holds only public
// prize subsets. No moves, seats or names enter it.
const rails = new Map()
function market(prizes) {
  const rail = prizes.slice().sort((a, b) => a - b)
  const key = rail.join(',')
  if (!rails.has(key)) {
    const n = rail.length,
      ranks = cards.slice(0, n)
    const prior = rail.map(() => blank().fill(1 / n, 1, n + 1))
    for (let t = 0; t < 32; t++) {
      const quote = prices(rail, [prior, prior, prior], [1 / 3, 1 / 3, 1 / 3], 1, 0.2)
      const response = allocate(ranks, quote, true)
      for (let j = 0; j < n; j++)
        for (const k of ranks) prior[j][k] += (2 / (t + 2)) * (response[j][k] - prior[j][k])
    }
    if (rails.size >= 64) rails.clear()
    rails.set(key, prior)
  }
  return prizes.map((x) => rails.get(key)[rail.indexOf(x)])
}

// Two orders per seat remain. Compare each pair of orders against the
// same rivals, using actual piece awards and the sole-win tiebreak.
// Remove weakly dominated orders before modelling likely choices.
function lastPair(scores, seat, hands, prizes, prior) {
  const utility = seats.map(() => [])
  for (let m = 0; m < 16; m++) {
    const end = scores.slice()
    for (let j = 0; j < 2; j++) {
      const winner = crownWinner(
        hands.map((hand, i) => hand[j ^ ((m >> i) & 1)]),
        prizes[j] < 0,
      )
      if (winner >= 0) end[winner] += Math.abs(prizes[j])
    }
    for (const i of seats) {
      const award = crownPlace(end, i)
      utility[i][m] = award + (award === 6 ? 0.4 : 0)
    }
  }
  let mix = seats.map(() => prior[0][2])
  function prefer(i, temp) {
    let gain = 0,
      better = false,
      worse = false
    for (let m = 0; m < 16; m++) {
      if (m & (1 << i)) continue
      const delta = utility[i][m | (1 << i)] - utility[i][m]
      if (delta > 0) better = true
      if (delta < 0) worse = true
      let probability = 1
      for (const k of seats) if (k !== i) probability *= m & (1 << k) ? mix[k] : 1 - mix[k]
      gain += probability * delta
    }
    if (better !== worse) return Number(better)
    return 1 / (1 + Math.exp(-gain / temp))
  }
  for (let t = 0; t < 6; t++)
    mix = seats.map((i) => mix[i] + (0.68 / (1 + 0.5 * t)) * (prefer(i, 0.25) - mix[i]))
  return hands[seat][Number(Math.random() < prefer(seat, 0.12))]
}

export function opening(v, prior, [security, loyalty, curious, share]) {
  if (v.names.length !== 4 || !v.strip || prior.length !== v.round - 1 || v.actions.length < 2) return
  const hands = seats.map((i) => cards.filter((rank) => prior.every((row) => row[i] !== rank)))
  const pots = v.strip
    .slice(v.round - 1)
    .map((c) => Number(c.text.slice(2)) * (c.text.startsWith('♨') ? -1 : 1))
  if (hands.some((hand) => hand.length !== pots.length)) return
  const field = market(pots)
  if (pots.length === 2) return String(lastPair(v.score, v.seat, hands, pots, field))
  const others = seats.filter((i) => i !== v.seat)
  // Apply the public model to each rival's own remaining ranks.
  const forecasts = others.map((i) =>
    field.map((row) => {
      const dist = blank()
      hands[i].forEach((rank, k) => {
        dist[rank] = row[k + 1]
      })
      return dist
    }),
  )
  const lead = Math.max(...v.score)
  const costs = others.map((i) => 0.2 + share * 0.6 + (v.score[i] === lead ? loyalty * 0.35 : 0))
  const pricesNow = prices(
    pots,
    forecasts,
    costs,
    1.03 + 0.44 * (security - 0.12),
    0.19 * (0.65 + curious * 0.92),
  )
  return String(allocate(hands[v.seat], pricesNow, false))
}
