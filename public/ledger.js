// The Ledger. A terminal bust counts as zero, including the case where
// both players bust. A move scores +1, 0 or -1 under best replies. No
// prediction about the opponent's habits enters this bound.
const cells = Array.from({ length: 25 }, (_, i) => i)
const lines = cells.map((k) =>
  cells.reduce(
    (mask, j) =>
      j !== k && (k % 5 === j % 5 || Math.floor(k / 5) === Math.floor(j / 5)) ? mask | (1 << j) : mask,
    0,
  ),
)
const safe = (x) => (x > 25 ? 0 : x)
const outcome = (a, b) => Math.sign(safe(a) - safe(b))
// Order likely moves first for pruning. The order never excludes an action.
const ranks = Array.from({ length: 5 }, (_, picks) =>
  Array.from({ length: 37 }, (_, own) =>
    Array.from({ length: 9 }, (_, i) => i + 1).sort(
      (a, b) =>
        Math.abs(a - (25 - own) / Math.max(1, picks)) - Math.abs(b - (25 - own) / Math.max(1, picks)),
    ),
  ),
)

export function ledgerMoves(faces, legal, scores, seat, round) {
  // A partial or malformed older review can still show the immediate sum.
  if (
    !Array.isArray(faces) ||
    faces.length !== 25 ||
    !Array.isArray(legal) ||
    !legal.length ||
    legal.length > 25 ||
    !Array.isArray(scores) ||
    scores.length !== 2 ||
    !Number.isInteger(round) ||
    round < 1 ||
    round > 8 ||
    seat !== (round - 1) % 2
  )
    return
  const board = faces.map((x) => (x === '×' ? 0 : Number(x)))
  if (
    board.some((n) => !Number.isInteger(n) || n < 0 || n > 9) ||
    board.filter(Boolean).length !== 26 - round ||
    new Set(legal).size !== legal.length ||
    legal.some((k) => !Number.isInteger(k) || !board[k])
  )
    return
  for (const i of [0, 1]) {
    const picked = (round - i) >> 1
    if (!Number.isInteger(scores[i]) || scores[i] < picked || scores[i] > 9 * picked) return
  }
  const byValue = Array(10).fill(0)
  let remaining = 0,
    nodes = 0
  for (const j of cells)
    if (board[j]) {
      byValue[board[j]] |= 1 << j
      remaining |= 1 << j
    }
  // Bit masks of all remaining values at or below each budget.
  const cheap = byValue.slice()
  for (let n = 1; n <= 9; n++) cheap[n] |= cheap[n - 1]
  function solve(mask, last, left, mine, theirs, alpha, beta, proof) {
    nodes++
    if (!left) return outcome(mine, theirs)
    const actions = mask & lines[last]
    // A square has eight other positions on its lines. Even on the final
    // pick only six earlier claims besides the last could be unavailable.
    // On the last pick the opponent's total is already fixed. A mask
    // can distinguish wins from ties and busts without enumerating the row.
    // A requested witness still needs a concrete reply, so use the loop.
    if (left === 1 && !proof) {
      const goal = safe(theirs)
      const fits = mine < 25 ? actions & cheap[Math.min(9, 25 - mine)] : 0
      if (!fits) return goal ? -1 : 0
      const match = goal - mine
      if (match < 1 || fits & ~cheap[Math.min(9, match)]) return 1
      return match <= 9 && fits & byValue[match] ? 0 : -1
    }
    const picks = (left + 1) >> 1
    if (mine + picks > 25 && theirs + (left >> 1) > 25) return 0
    let best = -2
    const order = ranks[picks][mine]
    for (let j = 0; j < 9; j++) {
      const n = order[j]
      for (let bits = actions & byValue[n]; bits; bits &= bits - 1) {
        const move = bits & -bits
        const next = 31 - Math.clz32(move)
        const score = 0 - solve(mask ^ move, next, left - 1, theirs, mine + n, -beta, -alpha)
        if (score > best) {
          best = score
          if (proof) proof.reply = next
        }
        if (best === 1 || best >= beta) return best
        alpha = Math.max(alpha, best)
      }
    }
    return best
  }
  const choices = legal.map((id) => {
    const move = { id }
    move.score =
      0 -
      solve(
        remaining ^ (1 << id),
        id,
        8 - round,
        scores[1 - seat],
        scores[seat] + board[id],
        -2,
        2,
        move,
      )
    return move
  })
  const best = Math.max(...choices.map((a) => a.score))
  return { choices, best, nodes }
}
