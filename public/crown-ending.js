import { hands, pots, prior } from './crown-choice.js'
import { crownPlace } from './programme.js'
import { crownWinner } from './scoring.js'

// Iris and Mara play the same cards in all four lines. Changing Sol’s
// sixth card also changes the forced last card. Score both prizes.
export function finish(rank, changed) {
  const sixth = [6, changed ? 7 : 3, 5, rank]
  const last = hands.map((pair, i) => pair.find((card) => card !== sixth[i]))
  const rounds = [...prior, sixth, last]
  const score = [0, 0, 0, 0]
  for (const [i, row] of rounds.entries()) {
    const winner = crownWinner(row, pots[i] < 0)
    if (winner >= 0) score[winner] += Math.abs(pots[i])
  }
  const pieces = score.map((_, i) => crownPlace(score, i))
  const place = {
    1: 'Joint third · 1 piece',
    2: 'Joint second · 2 pieces',
    4: 'Second · 4 pieces',
    5: 'Joint first · 5 pieces',
  }[pieces[3]]
  const line = changed
    ? rank === 5
      ? 'Sol takes one point. You take four and share first place with Sol.'
      : 'The 7s tie, then the 5s tie. Three players on zero split six pieces.'
    : rank === 5
      ? 'Iris wins with 6. Your 7 ties Sol. You split two pieces with Mara.'
      : 'Your 7 beats Iris’s 6. Sol takes four, but one point earns you second.'
  return { rounds, score, pieces, place, line }
}
