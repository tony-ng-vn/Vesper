import { auctionGame } from '../public/gold.js'
import { income, balance, quote } from './market.js'
import { sample } from './bots-mix.js'

// Firm names permute the same board every day. Neither their order nor
// unrevealed future days can affect the value. Solve for win minus loss.
const solve = auctionGame(3)
const book = new Map()
const high = { p: [0, 0, 1], v: 0 }
export function marketPolicy(days, lead, mine, rival) {
  if (!days || (!mine && !rival)) return lead ? { v: Math.sign(lead), p: high.p } : high
  const key = ((days * 201 + lead) * 4 + mine) * 4 + rival
  const found = book.get(key)
  if (found) return found
  const matrix = new Float64Array(9)
  const p = [0, 0, 0]
  let min = 1,
    max = -1
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      const x = quote[i],
        y = quote[j]
      const delta = income(x, y, mine, rival) - income(y, x, rival, mine)
      const v = marketPolicy(
        days - 1,
        lead + (days === 1 ? 2 : 1) * delta,
        balance(x, mine),
        balance(y, rival),
      ).v
      min = Math.min(min, v)
      max = Math.max(max, v)
      matrix[3 * i + j] = v
    }
  // If the match result is already independent of this decision, play
  // for today's margin. Do not arbitrarily burn the cheapest certificate.
  let v
  if (max - min < 1e-12) {
    v = (min + max) / 2
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const x = quote[i],
          y = quote[j]
        matrix[3 * i + j] = (income(x, y, mine, rival) - income(y, x, rival, mine)) / 11
      }
    solve(matrix, 3, 3, p)
  } else v = solve(matrix, 3, 3, p)
  const best = { p, v }
  book.set(key, best)
  return best
}
export function invest(v, ctx) {
  const { prices, warrants } = v.market
  const i = v.seat,
    j = 1 - i
  const mine = warrants[i],
    rival = warrants[j]
  const { p } = marketPolicy(10 - v.round, v.score[i] - v.score[j], mine, rival)
  // House favours the premium firm a little more often. New players
  // occasionally leave an opening to catch a nine with a warrant.
  if (!ctx.expert && Math.random() < (ctx.relaxed ? 0.44 : 0.18)) return prices.indexOf(9)
  return prices.indexOf(quote[sample(p)])
}
