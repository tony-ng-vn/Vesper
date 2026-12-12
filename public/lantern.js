// A miss on the 6 × 6 board is a public Manhattan distance. Every target
// still compatible with all earlier clues has the same conditional weight.
const cells = Array.from({ length: 36 }, (_, k) => k)
const distance = cells.map((a) =>
  cells.map((b) => Math.abs((a % 6) - (b % 6)) + Math.abs(Math.floor(a / 6) - Math.floor(b / 6))),
)

// Backward induction verifies this shortcut on every reachable group of
// targets and number of probes (tests/lantern.test.js). It is specific to
// this board, no repeated probes and a uniform initial deal.
function replyWins(group, used) {
  if (group.length !== 3) return Math.ceil(group.length / 2)
  const [a, b, c] = group
  // An equal pair of distances lets us guess the apex, then compete for
  // either of two targets if we miss.
  if (new Set([distance[a][b], distance[b][c], distance[c][a]]).size < 3) return 2
  // Otherwise every direct guess hands over a certain win on a miss.
  // A probe equidistant from all three passes the dilemma back unchanged.
  // Every earlier probe is of this kind, and cannot be played again.
  let passes = -used
  for (const d of distance) if (d[a] === d[b] && d[b] === d[c]) passes++
  return 1 + (passes % 2)
}

export function lanternPlan(board) {
  if (board.length !== cells.length) return
  const open = cells.filter((k) => board[k] === '')
  const clues = cells.filter((k) => board[k] !== '')
  const possible = open.filter((k) => clues.every((j) => distance[k][j] === Number(board[j])))
  if (!possible.length) return
  const wins = []
  for (const k of open) {
    const misses = []
    for (const t of possible) if (t !== k) (misses[distance[k][t]] ??= []).push(t)
    // The current player wins every target except those won by the reply.
    // Count a direct hit once by omitting it from the miss groups.
    wins[k] = possible.length
    for (const group of misses) if (group) wins[k] -= replyWins(group, clues.length + 1)
  }
  const best = Math.max(...open.map((k) => wins[k]))
  const direct = Math.max(...possible.map((k) => wins[k]))
  // Prefer the chance of an immediate hit when it costs no winning chances.
  const picks = (direct === best ? possible : open).filter((k) => wins[k] === best)
  return { possible, wins, best, direct, picks }
}
