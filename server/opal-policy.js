import { numbers } from './bots-common.js'
import { sample } from './bots-mix.js'
import { firstSale, opal, railKey } from './opal.js'
import { prices } from './opal-book.js'

const marks = ['☀', '♦', '●']
export function opalChoice(v, prior, { draw, facts }, curiosity, read = Math.random) {
  if (prior.length !== v.round - 1 || !v.strip || !v.holdings) return
  const [a, b] = numbers(v.prompt)
  // The existing unopposed subset search can buy the best remaining set.
  if (!b || !a || v.round === v.of) return
  const order = v.strip.map((c) => marks.indexOf(c.text))
  if (order.includes(-1)) return
  const lots = order.slice(prior.length)
  if (v.firstBuyer === -1) return String(sample(firstSale(lots, draw).weights))
  if (v.firstBuyer != null) draw = v.firstBuyer === v.seat ? 1 : -1
  if (a === 18 && b === 18 && lots.length >= 3) {
    const bids = prices[railKey(lots, draw)]
    if (bids) return String(sample(bids))
  }

  const them = [0, 0, 0]
  let repeated = 0
  for (let j = 0; j < prior.length; j++) {
    const rival = prior[j][1 - v.seat]
    if (rival > prior[j][v.seat]) them[order[j]]++
    if (rival === facts[j]) repeated++
  }
  const game = opal(lots, draw)
  const { weights, expected } = game.policy(a, b, v.holdings, them)
  // A report describes a different auction. Test it only after two bids
  // have recurred and only if the counter retains our guaranteed value.
  const bid = facts[prior.length] + 1
  if (
    repeated >= 2 &&
    Number.isInteger(bid) &&
    bid > 0 &&
    bid <= a &&
    bid <= b + 1 &&
    game.secure(a, b, v.holdings, them, bid, expected - 1e-9) &&
    read() < (curiosity * (1 + repeated)) / (1 + prior.length - repeated)
  )
    return String(bid)
  return String(sample(weights))
}
