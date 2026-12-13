import { auctionGame, goldGame } from '../public/gold.js'
import { goldOpening } from './gold-prices.js'
import { sample } from './bots-mix.js'

// Only settled bids can suggest a habit. Against an unpredictable guest
// or a forced last outcome follow the protected strategy. Otherwise let
// a reply to a repeated bid earn some weight, while bounding what a
// deliberate change of plan can cost at this decision.
export function goldBid(v, prior, lots, x, y) {
  const { seat, round, holdings, stakes = 0 } = v
  if (round === 1) return sample(goldOpening(lots, stakes))
  const { policy, expected, board } = goldGame(lots, stakes).solve(round - 1, holdings, x, y)
  const habit = prior.at(-1)?.[1 - seat]
  if (
    prior.length === round - 1 &&
    prior.length >= 2 &&
    habit <= y &&
    prior.every((pair) => pair[1 - seat] === habit)
  ) {
    const m = Math.min(y, 4) + 1
    let best = -2,
      safe = -2,
      bid = -1,
      base = 0
    for (let i = 0; i < policy.length; i++) {
      const gain = board[5 * i + habit]
      base += gain * policy[i]
      let worst = Infinity
      for (let j = 0; j < m; j++) worst = Math.min(worst, board[5 * i + j])
      if (gain > best + 1e-9 || (Math.abs(gain - best) < 1e-9 && worst > safe + 1e-9)) {
        best = gain
        safe = worst
        bid = i
      }
    }
    // Two identical public bids are weak evidence.
    // Measure risk in match points. The ±1 utilities double that scale.
    const budget = prior.length === 2 ? 0.05 : 0.12
    const risk = Math.max(0, expected - safe)
    if (
      best > base + 1e-8 &&
      expected < 1 - 1e-8 &&
      Math.random() < (risk > 0 ? Math.min(0.8, budget / risk) : 0.8)
    )
      return bid
  }
  return sample(policy)
}

// House looks ahead one more sale. Even the final margin plus a
// 12-point win bonus fits within 12 coins + 2 × 16 + 12 points.
// Scale the forecast to fit the same ±1 solver that Expert uses.
const auction = auctionGame(),
  prices = new Float64Array(25)
export function projectSale(max, otherMax, future, root) {
  // Resolve all nested forecasts before reusing the price matrix.
  const ties = [],
    take = [0],
    pass = [0]
  for (let i = 0; i <= Math.min(max, otherMax); i++) ties.push(future(0, i))
  for (let i = 1; i <= max; i++) take.push(future(i))
  for (let j = 1; j <= otherMax; j++) pass.push(future(-j))
  for (let i = 0; i <= max; i++)
    for (let j = 0; j <= otherMax; j++)
      prices[5 * i + j] = (i === j ? ties[i] : i > j ? take[i - j] : pass[j - i]) / 64
  const policy = root ? new Float64Array(max + 1) : undefined
  return { policy, value: 64 * auction(prices, max + 1, otherMax + 1, policy) }
}
