import { auction } from '../public/auction.js'

// If every bid has tied, neutral minimax often recommends that both
// players choose the same next bid. See how costly the alternatives
// actually are, counting the risk carried over if another lot is tied.
function spread(prices, risk, continuation) {
  // Prices are the value of taking this lot at each price, decreasing
  // with the cost. At equal budgets and scores losing at i is worth the
  // opposite. Bid zero can never win, so a positive sentinel suffices.
  const safe = prices.findLastIndex((x) => x >= 0)
  const reply = (i, j) => (i === j ? continuation : i < j ? -prices[j] : prices[i])
  const weights = new Float64Array(16)
  weights[safe] = 1
  const worst = Float64Array.from(weights, (_, j) => reply(safe, j))
  // Reduce the chance two copies tie. Move toward a new pure bid
  // only as far as every rival response still respects the risk cap.
  for (let step = 0; step < 16; step++) {
    const match = weights.reduce((sum, p) => sum + p * p, 0)
    let best = 1e-12,
      choice,
      mass
    for (let i = 0; i < 16; i++) {
      if (weights[i] >= match) continue
      // Never include a single price that would concede more than 0.75
      // utility (37.5 percentage points) to its strongest counter.
      if (i < safe ? prices[i + 1] > 0.75 : i > safe && prices[i] < -0.75) continue
      const slope = match - weights[i]
      const curvature = match + 1 - 2 * weights[i]
      let shift = slope / curvature
      for (let j = 0; j < 16; j++) {
        const v = reply(i, j)
        if (v < -risk) shift = Math.min(shift, (worst[j] + risk) / (worst[j] - v))
      }
      const gain = shift * (2 * slope - shift * curvature)
      if (shift > 0 && gain > best) {
        best = gain
        choice = i
        mass = shift
      }
    }
    if (choice === undefined) break
    for (let j = 0; j < 16; j++) {
      weights[j] *= 1 - mass
      worst[j] += (reply(choice, j) - worst[j]) * mass
    }
    weights[choice] += mass
  }
  return { weights, floor: Math.min(...worst) }
}

// Cache only public price curves for untouched tables. There are 1,920
// ordered suffixes of length three or more in the published six lots.
const curves = new Map()
export function auctionBids(lots, a, b, d, draw = 0, nerve = 0) {
  if (draw || a !== 15 || b !== 15 || d || lots.length < 3)
    return auction(lots, draw).policy(a, b, d).weights
  let floor = 0,
    weights,
    game,
    key = lots.slice(-2).join('')
  // Give the six-lot opening up to 7–10 percentage points of risk.
  // Reduce the total allowance after each tie. No extra risk is taken
  // after the first sale, on the last two lots or with a decisive draw.
  const cap = 0.17 + 0.03 * nerve
  for (let k = lots.length - 3; k >= 0; k--) {
    key = lots[k] + key
    let prices = curves.get(key)
    if (!prices) {
      game ??= auction(lots)
      prices = Float64Array.from({ length: 16 }, (_, i) =>
        i === 0 ? 1 : game.value(k + 1, 15 - i, 15, lots[k]),
      )
      curves.set(key, prices)
    }
    ;({ weights, floor } = spread(prices, (cap * (lots.length - k - 2)) / 4, floor))
  }
  return weights
}
