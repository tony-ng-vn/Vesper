// Both players knew the same six cards. A policy prices all legal replies,
// never the rival's pending choice, future cards or a private review.
import { auctionGame } from '../public/gold.js'
import { afterimage, cardNumber, poker, remembered } from '../public/scoring.js'
import { best, ids, margin, range } from './bots-common.js'
import { sample } from './bots-mix.js'

const solve = auctionGame(15)
const matrix = new Float64Array(225)
// Relative price of a tied hand, with a win at +1 and a loss at −1.
// Indexed by hands left (including this one) and magnitude of the lead.
// At the edge a tie locks the match. Inner prices approximate future deals
// from independent synthetic play. See scripts/afterimage.js.
const draws = [[], [0, 1], [0, 0.175, 1], [0, 0.247, 0.295], [0, 0.126]]
export function afterimagePlan(pairs, ranks, left, lead) {
  const draw = Math.sign(lead) * (draws[left]?.[Math.abs(lead)] ?? 0)
  const n = pairs.length
  for (let i = 0; i < n; i++) {
    matrix[i * 15 + i] = draw
    for (let j = 0; j < i; j++) {
      const delta = afterimage(pairs[i], pairs[j], ranks[i], ranks[j])
      matrix[i * 15 + j] = delta || draw
      matrix[j * 15 + i] = -delta || draw
    }
  }
  const policy = new Float64Array(n)
  const expected = solve(matrix, n, n, policy)
  return { expected, policy }
}

function possibilities(v) {
  const cards = v.memorize.map(cardNumber)
  const shared = v.strip.map((c) => cardNumber(c.text))
  const choices = ids(v)
  const pairs = choices.map((id) => remembered(cards, id))
  const ranks = pairs.map((p) => poker([...shared, ...p]))
  return { cards, choices, pairs, ranks }
}

// A resident can remember a guest who always goes for the highest
// or lowest hand. Reduce each settled public deal to two signs.
export function memoryRead(v, reveal) {
  const { choices, ranks } = possibilities(v)
  const high = Math.max(...ranks),
    low = Math.min(...ranks)
  return reveal.map((id) => {
    const rank = ranks[choices.indexOf(Number(id))]
    return rank === high ? 1 : rank === low ? -1 : 0
  })
}

export function afterimageChoice(v, ctx) {
  const { choices, pairs, ranks, cards } = possibilities(v)
  const positions = range(choices.length)
  const gain = (i, j) => afterimage(pairs[i], pairs[j], ranks[i], ranks[j])
  if (ctx.expert) {
    const { prior } = ctx
    const habit = prior.at(-1)?.[1 - v.seat]
    // Risk at most a fifth of the policy after two consistent reveals.
    if (
      habit &&
      prior.length >= 2 &&
      prior.every((p) => p[1 - v.seat] === habit) &&
      Math.random() < (prior.length === 2 ? 0.12 : 0.2)
    ) {
      const guess = (habit > 0 ? Math.max : Math.min)(...ranks)
      const likely = positions.filter((j) => ranks[j] === guess)
      return choices[best(positions, (i) => likely.reduce((sum, j) => sum + gain(i, j), 0))]
    }
    const { policy } = afterimagePlan(pairs, ranks, v.of - v.round + 1, margin(v))
    return choices[sample(policy)]
  }
  if (ctx.relaxed) {
    // A casual player can lose track of one position and favour high hands.
    const forgotten = cards[Math.floor(Math.random() * cards.length)]
    return choices[best(positions, (i) => (pairs[i].includes(forgotten) ? -1 : ranks[i]))]
  }
  // House counts the hands a pair can beat, giving an extra vote to the
  // obvious high hand. Bolder residents lay more traps for that favourite.
  const high = best(positions, (i) => ranks[i])
  if (Math.random() < 0.5 - ctx.nerve * 0.15) return choices[high]
  function cover(i) {
    let total = (4 + 2 * ctx.nerve) * gain(i, high)
    for (const j of positions) total += gain(i, j)
    return total
  }
  return choices[best(positions, cover, 3)]
}
