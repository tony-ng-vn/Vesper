// Synthetic deals only. Run node scripts/afterimage.js or pass --prices=4096
// to regenerate the small score-aware table in server/bots-memory.js.
import assert from 'node:assert/strict'
import { keyed, options } from './bot-tools.js'
import { start, view, bot, play, deck } from '../server/games.js'
import { afterimagePlan } from '../server/bots-memory.js'
import { auctionGame } from '../public/gold.js'
import { poker, remembered } from '../public/scoring.js'

const seed = 241215
const original = Math.random
const ids = view(start('memory'), 0).actions.map((a) => a.id)
function deal() {
  const cards = deck()
  const pairs = ids.map((k) => remembered(cards.slice(3, 9), k))
  const ranks = pairs.map((p) => poker([...p, ...cards.slice(0, 3)]))
  const board = new Int8Array(225)
  for (let i = 0; i < 15; i++)
    for (let j = 0; j < 15; j++)
      board[i * 15 + j] =
        Math.sign(ranks[i] - ranks[j]) * (pairs[i].some((p) => pairs[j].includes(p)) ? -1 : 1)
  return { cards, board, pairs, ranks }
}

function prices(n) {
  const boards = Array.from({ length: n }, (_, k) => {
    Math.random = keyed(['continuation', k, seed])
    return deal().board
  })
  const matrix = new Float64Array(225)
  const solve = auctionGame(15)
  let future = [0, 1, 1, 1, 1]
  const rows = [[]]
  for (let left = 1; left <= 4; left++) {
    const next = [0, 1, 1, 1, 1]
    const row = [0]
    for (let d = 1; d <= Math.min(left, 5 - left); d++) {
      const lose = future[d - 1],
        tie = future[d],
        win = future[d + 1]
      // Rescale future match values so a won deal pays +1 and a loss −1.
      const u = (2 * tie - win - lose) / (win - lose)
      row.push(u)
      if (left === 4) break
      let sum = 0
      for (const board of boards) {
        for (let i = 0; i < matrix.length; i++) matrix[i] = board[i] || u
        sum += solve(matrix, 15, 15)
      }
      next[d] = (win + lose + (sum / n) * (win - lose)) / 2
    }
    rows.push(row)
    future = next
  }
  return { seed, deals: n, rows }
}

function screen(n) {
  const tests = [
    ['classic', 'expert', 'expert'],
    ['current', 'expert', 'expert'],
    ['current', 'expert', 'house'],
    ['current', 'expert', 'relaxed'],
    ['current', 'house', 'relaxed'],
    ['current', 'expert', 'high'],
    ['current', 'expert', 'low'],
    ['current', 'protected', 'high'],
    ['current', 'protected', 'low'],
    ['current', 'expert', 'random'],
    ['current', 'house', 'random'],
    ['current', 'relaxed', 'random'],
  ].map(([rules, first, second]) => ({
    rules,
    first,
    second,
    wins: 0,
    draws: 0,
    losses: 0,
    tied: 0,
    score: [0, 0],
  }))
  let pure = 0,
    worst = 0,
    support = 0
  for (let k = 0; k < n; k++) {
    const tape = Array.from({ length: 5 }, (_, round) => {
      Math.random = keyed([seed, k, round, 'deal'])
      const fixture = deal()
      const { board, pairs, ranks } = fixture
      const { policy } = afterimagePlan(pairs, ranks, 5, 0)
      assert.ok(Math.abs(policy.reduce((a, b) => a + b, 0) - 1) < 1e-8)
      for (let i = 0; i < 15; i++) {
        let reply = 0
        for (let j = 0; j < 15; j++) reply += board[i * 15 + j] * policy[j]
        worst = Math.max(worst, reply)
        if (policy[i] > 1e-8) support++
        if (board.subarray(i * 15, i * 15 + 15).every((x) => x >= 0)) pure++
      }
      return fixture
    })
    for (const row of tests) {
      const state = start('memory')
      if (row.rules === 'classic') delete state.overlapLow
      const seat = k % 2
      for (const [r, { cards, board, ranks }] of tape.entries()) {
        state.deck = cards
        const chosen = []
        for (const i of [0, 1]) {
          Math.random = keyed([seed, k, r, i])
          const kind = i === seat ? row.first : row.second
          const pick =
            kind === 'high'
              ? ids[ranks.indexOf(Math.max(...ranks))]
              : kind === 'low'
                ? ids[ranks.indexOf(Math.min(...ranks))]
                : kind === 'random'
                  ? ids[Math.floor(Math.random() * 15)]
                  : kind === 'protected'
                    ? bot({ ...state, recalled: undefined }, i, 'expert')
                    : bot(state, i, kind)
          assert.ok(play(state, i, pick), [seed, k, r, kind, pick])
          chosen.push(ids.indexOf(pick))
        }
        const gain = state.ruling.gain
        if (row.rules === 'current')
          assert.equal(gain[0] - gain[1], board[15 * chosen[0] + chosen[1]], [seed, k, r].join('/'))
        if (gain[0] === gain[1]) row.tied++
      }
      assert.ok(state.over && state.rev === 5)
      row.score[0] += state.score[seat]
      row.score[1] += state.score[1 - seat]
      if (state.winner < 0) row.draws++
      else if (state.winner === seat) row.wins++
      else row.losses++
    }
  }
  assert.ok(worst < 1e-8)
  return { seed, matchesPerPair: n, pure, worst, support: support / (5 * n), tests }
}

try {
  const { count = 1000, prices: n } = options()
  assert.ok(Number.isSafeInteger(+(n ?? count)) && +(n ?? count) > 0)
  console.log(JSON.stringify(n ? prices(+n) : screen(+count), null, 2))
} finally {
  Math.random = original
}
