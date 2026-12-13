// Two-player simultaneous choices, with payoffs in [−1, 1]. The input row
// stride is the maximum number of actions per seat. The sale has five
// possible bids. Other games can use their own width and private workspace.
export function auctionGame(width = 5) {
  const stride = width + 1
  const table = new Float64Array(stride * stride)
  const rows = new Int8Array(width),
    columns = new Int8Array(width)
  const tolerance = 2e-12
  return solve

  function solve(matrix, n, m, policy) {
    // Translate to positive payoffs. The dual problem maximizes sum(y)
    // subject to (matrix+2)y <= 1. A pivot exchanges a choice with one slack
    // variable. The last row then contains the weights of the other seat.
    const end = stride * n
    for (let i = 0; i < n; i++) {
      rows[i] = m + i
      const row = stride * i
      for (let j = 0; j < m; j++) table[row + j] = matrix[width * i + j] + 2
      table[row + m] = 1
    }
    for (let j = 0; j < m; j++) {
      columns[j] = j
      table[end + j] = -1
    }
    table[end + m] = 0
    for (let pass = 0; pass <= 300; pass++) {
      let entry = -1,
        exit = -1
      // Bland's rule breaks degeneracy if the quick pivot takes too long.
      for (let j = 0; j < m; j++) {
        if (table[end + j] >= -tolerance) continue
        if (
          entry < 0 ||
          (pass < 12 ? table[end + j] < table[end + entry] : columns[j] < columns[entry])
        )
          entry = j
      }
      if (entry < 0) {
        const scaling = 1 / table[end + m]
        if (policy) {
          policy.fill(0)
          for (let j = 0; j < m; j++)
            if (columns[j] >= m) policy[columns[j] - m] = Math.max(0, table[end + j] * scaling)
        }
        return scaling - 2
      }
      let limit = Infinity
      for (let i = 0; i < n; i++)
        if (table[stride * i + entry] > tolerance) {
          const ratio = table[stride * i + m] / table[stride * i + entry]
          if (ratio < limit - tolerance || (ratio <= limit + tolerance && rows[i] < rows[exit])) {
            exit = i
            limit = ratio
          }
        }
      if (exit < 0) break
      const pivot = stride * exit,
        inv = 1 / table[pivot + entry]
      table[pivot + entry] = 1
      for (let j = 0; j <= m; ++j) table[pivot + j] *= inv
      for (let row = 0; row <= end; row += stride) {
        if (row === pivot) continue
        const weight = table[row + entry]
        if (!weight) continue
        table[row + entry] = 0
        for (let j = 0; j <= m; ++j) table[row + j] -= weight * table[pivot + j]
      }
      const leaving = rows[exit]
      rows[exit] = columns[entry]
      columns[entry] = leaving
    }
    throw new Error('Indeterminate auction game')
  }
}

const smallest = (held) => Math.min(held & 31, (held >> 5) & 31, held >> 10)
const sale = auctionGame()
const finals = new Float64Array(6075)
function clearing(board, n, m, take, lose, tie, policy) {
  if (!policy) {
    // A larger winning gap is never better. Check pure guarantees in
    // linear time before attempting a mixed strategy.
    let a = -1,
      b = 1
    for (let i = 0; i < n; i++)
      a = Math.max(a, Math.min(i ? take[i] : 1, i < m ? tie[i] : 1, i + 1 < m ? lose[1] : 1))
    for (let j = 0; j < m; j++)
      b = Math.min(b, Math.max(j ? lose[j] : -1, j < n ? tie[j] : -1, j + 1 < n ? take[1] : -1))
    if (b - a < 2e-12) return (a + b) * 0.5
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) board[i * 5 + j] = i > j ? take[i - j] : i === j ? tie[i] : lose[j - i]
  // Keep the full root board for reviews. In the solve, one above the
  // rival’s ceiling already takes the lot against every possible reply.
  return sale(board, Math.min(n, m + 1), Math.min(m, n + 1), policy)
}
function position(board, q, sold) {
  return {
    board,
    q,
    sold,
    memo: new Map(),
    w: new Float64Array(5),
    l: new Float64Array(5),
    t: new Float64Array(5),
  }
}
function terminal(state, n, m, mine, them, d, distribution) {
  const { q, w, l, t } = state,
    half = q >> 1
  // d encodes the doubled coin lead and the cut's draw preference.
  // At the sixth sale only two gap thresholds and the split outcome
  // can affect the result. Clamp each threshold at the largest bid.
  const win = d + 4 * (smallest(mine + q) - smallest(them)) - 2
  const pass = -d + 4 * (smallest(them + q) - smallest(mine)) - 2
  const tie = Math.sign(d + 4 * (smallest(mine + half) - smallest(them + half)))
  const key =
    ((((n - 1) * 5 + m - 1) * 9 + Math.max(0, Math.min(win + 1, 8))) * 9 +
      Math.max(0, Math.min(pass + 1, 8))) *
      3 +
    tie +
    1
  if (!distribution && finals[key]) return finals[key] - 2
  for (let i = 1; i < n; i++) w[i] = Math.sign(win - 2 * (i - 1))
  for (let j = 1; j < m; j++) l[j] = -Math.sign(pass - 2 * (j - 1))
  for (let i = 0; i < Math.min(n, m); i++) t[i] = tie
  const val = clearing(state.board, n, m, w, l, t, distribution)
  finals[key] = val + 2
  return val
}
export function goldGame(lots, stake = 0) {
  // Each color total is between 0 and 16, so five bits suffice. The
  // published lots account for both collections after every split.
  let sold = 0
  const board = new Float64Array(25)
  const records = lots.map(([color, amount]) => {
    const q = amount << (5 * color)
    const rec = position(board, q, sold)
    sold += q
    return rec
  })
  const last = lots.length - 1
  function value(k, mine, x, y, distribution) {
    const state = records[k],
      them = state.sold - mine
    if (!distribution && !stake) {
      if (mine === them && x === y) return 0
      if (mine > them || (mine === them && x > y)) return -value(k, them, y, x)
    }
    // One above the rival’s ceiling already takes the lot. Any higher
    // bid has the same award and reduces the purse for every reply.
    const n = Math.min(4, x, distribution ? 4 : y + 1) + 1,
      m = Math.min(4, y, distribution ? 4 : x + 1) + 1
    if (k === last) return terminal(state, n, m, mine, them, 2 * (x - y) + stake, distribution)
    const key = (mine * 13 + x) * 13 + y
    const { q, w, l, t, memo } = state
    if (!distribution) {
      const known = memo.get(key)
      if (known !== undefined) return known
    }
    for (let i = 1; i < n; i++) w[i] = value(k + 1, mine + q, x - i, y)
    for (let j = 1; j < m; j++) l[j] = value(k + 1, mine, x, y - j)
    for (let i = 0; i < Math.min(n, m); i++) t[i] = value(k + 1, mine + (q >> 1), x - i, y - i)
    const val = clearing(board, n, m, w, l, t, distribution)
    memo.set(key, val)
    return val
  }
  return {
    solve(k, colors, x, y) {
      const mine = colors[0] + 32 * colors[1] + 1024 * colors[2]
      const policy = new Float64Array(Math.min(4, x) + 1)
      const expected = value(k, mine, x, y, policy)
      return { expected, policy, board: board.slice() }
    },
  }
}
