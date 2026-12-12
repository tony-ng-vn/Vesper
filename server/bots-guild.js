import { mixture, sample } from './bots-mix.js'
import { range, margin, sum } from './bots-common.js'
export const nineLines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]
const include = range(9).map((k) => nineLines.filter((line) => line.includes(k)))
// Model each remaining coin as assigned independently to a future tile.
// A side cannot claim more tiles than its budget, and a tie gives neither
// side a tile. With no rival coins the most efficient win costs exactly one.
// This small table contains only the 0–16 coin budgets and horizon.
const weight = 0.4
const ways = range(17).map((n) => {
  const a = [1]
  for (let i = 0; i < n; i++) a.push((a[i] * (n - i)) / (i + 1))
  return a
})
const future = range(9).map((n) => {
  if (!n) return
  const mass = range(17).map((x) =>
    range(x + 1).map((j) => ways[x][j] * (1 / n) ** j * (1 - 1 / n) ** (x - j)),
  )
  return mass.map((p, x) =>
    mass.map((q, y) => {
      if (!y) return Math.min(x, n) / n
      let chance = 0
      for (let j = 1; j < p.length; j++)
        for (let k = 0; k < j && k < q.length; k++) chance += p[j] * q[k]
      return chance
    }),
  )
})
// Blend a forecast of ordinary evenly paced bids with simultaneous
// counterplay. The model sees public balances and the visible tile only.
function solve(matrix, y, n, epochs) {
  const avg = y / n
  const prior = matrix[0].map((_, j) => Math.exp(-0.5 * ((j - avg) / (0.86 + avg * 0.21)) ** 2))
  const total = sum(prior)
  for (const row of matrix) {
    const expected = sum(row.map((q, j) => q * prior[j])) / total
    for (let j = 0; j < row.length; j++) row[j] = row[j] * (1 - weight) + expected * weight
  }
  return mixture(matrix, epochs)
}
function projected(board, tile, remaining, own, rival) {
  const viable = [1, -1].map((sign) =>
    nineLines
      .filter((row) => row.every((k) => !board[k] || board[k] === sign))
      .map((row) => [
        row.includes(tile),
        row.reduce((n, k) => n + (!board[k] && k !== tile ? 1 : 0), 0),
      ])
      .filter(([hit, free]) => free || hit),
  )
  function lineValue(side, p, won, budget) {
    let v = 0
    for (const [hit, free] of viable[side])
      if ((won || !hit) && budget >= free) v += 4 * (free ? p ** free : 1)
    return v
  }
  const matrix = range(Math.min(own, rival + 1) + 1).map((a) =>
    range(Math.min(rival, own + 1) + 1).map((b) => {
      const x = own - a,
        y = rival - b
      const p = future[remaining][x][y]
      const q = future[remaining][y][x]
      return (
        Math.sign(a - b) + remaining * (p - q) + lineValue(0, p, a > b, x) - lineValue(1, q, b > a, y)
      )
    }),
  )
  return solve(matrix, rival, remaining + 1, 64)
}
function place(board, k, w) {
  board[k] = w || 2
  return w * (1 + 4 * include[k].filter((line) => line.every((j) => board[j] === w)).length)
}
const signs = [-1, 0, 1]
// Score all nine win/tie/loss combinations for the last two tiles, including
// crossing lines. A match win outweighs any possible two-tile score swing.
function results(board, q, p, diff) {
  const values = signs.map((w) => {
    const d = diff + place(board, q, w)
    return signs.map((last) => {
      const end = d + place(board, p, last)
      board[p] = 0
      return Math.sign(end) * 32 + end
    })
  })
  board[q] = 0
  return values
}
// On the final tile, whoever has more coins can force the win. Equal
// balances can force a tie. The previous bid determines those balances.
function two(values, own, rival, nested) {
  if (!own && !rival) return { value: values[1][1] }
  const matrix = range(Math.min(own, rival + 1) + 1).map((a) =>
    range(Math.min(rival, own + 1) + 1).map(
      (b) => values[Math.sign(a - b) + 1][Math.sign(own - a - rival + b) + 1],
    ),
  )
  return solve(matrix, rival, 2, nested ? 28 : 96)
}
// A rival with no coins must bid zero. One coin buys any desired tile,
// so order no longer matters. Compare all affordable subsets of the
// unseen squares before spending on a tile that cannot complete a line.
function unopposed(board, tile, hidden, coins) {
  if (coins > hidden.length) return 1
  function value(index, left) {
    if (!left) return 0
    const k = hidden[index]
    const take = place(board, k, 1) + value(index + 1, left - 1)
    board[k] = 0
    return hidden.length - index === left ? take : Math.max(take, value(index + 1, left))
  }
  const defer = value(0, coins)
  const claim = place(board, tile, 1) + value(0, coins - 1)
  return Number(claim >= defer)
}
export function guild(v, prior, own, rival) {
  const tile = v.cells.findIndex((c) => c.lit)
  const board = v.cells.map((c) =>
    c.text === '○' ? (v.seat ? -1 : 1) : c.text === '●' ? (v.seat ? 1 : -1) : 0,
  )
  for (const [x, y, k] of prior) if (x === y && k != null) board[k] = 2
  const hidden = range(9).filter((k) => !board[k] && k !== tile)
  const remaining = 9 - v.round
  if (!rival) return hidden.length === remaining ? unopposed(board, tile, hidden, own) : 1
  if (hidden.length === remaining) {
    if (remaining === 1)
      return sample(two(results(board, tile, hidden[0], margin(v)), own, rival, false).policy)
    // Two unrevealed tiles can arrive in either order. Average both, with
    // a bounded search for smaller budgets. Old saves with incomplete
    // public history and larger auctions use projected line values.
    if (remaining === 2 && (own + 1) * (rival + 1) <= 80) {
      const tables = signs.map((w) => {
        const d = margin(v) + place(board, tile, w)
        return hidden.map((k, j) => results(board, k, hidden[1 - j], d))
      })
      const matrix = range(Math.min(own, rival + 1) + 1).map((a) =>
        range(Math.min(rival, own + 1) + 1).map((b) => {
          const values = tables[Math.sign(a - b) + 1]
          return (
            (two(values[0], own - a, rival - b, true).value +
              two(values[1], own - a, rival - b, true).value) /
            2
          )
        }),
      )
      return sample(solve(matrix, rival, 3, 96).policy)
    }
  }
  return sample(projected(board, tile, remaining, own, rival).policy)
}
