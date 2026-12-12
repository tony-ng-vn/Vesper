// Bagh-Chal has an asymmetric objective. A goat cannot rescue the herd
// by making its own last piece immobile, and five captures end the game.
// Search only the published counters, graph, score and previous positions.
import { best, ids, range, position } from './bots-common.js'

export function herd(v, { expert, prior }) {
  const seat = v.seat
  const graph = range(25).map(() => [])
  for (const [a, b] of v.lines) {
    graph[a].push(b)
    graph[b].push(a)
  }
  const jumps = graph.map((g, k) => g.map((j) => (graph[j].includes(2 * j - k) ? 2 * j - k : -1)))
  const b = v.cells.map((c) => (c.text === '♜' ? 1 : c.text === '♙' ? 0 : -1))
  const from = v.cells.findIndex((c) => c.lit)
  const legal = ids(v)
  const placed = v.score[0] + v.score[1]
  const eaten = v.score[1]
  const side = seat ? 1 : -1
  const depth = expert ? 3 : 2
  // One capture outweighs ordinary mobility. The lower weight of a
  // threatened jump leaves room for a reply if the goats move first.
  const jumpBonus = 65
  const win = 1e5
  // Depth-first alpha-beta, alternating the two different move generators.
  // Early exits preserve short turn times on a busy shared game server.
  function search(who, count, captures, left, alpha, beta) {
    if (captures === 5) return win + 4 * left
    if (left === 0) {
      let space = 0,
        threats = 0,
        stuck = 0,
        center = 0,
        goatFree = false
      for (let a = 0; a < 25; a++) {
        if (b[a] === 0 && !goatFree && count === 20) {
          for (const j of graph[a])
            if (b[j] < 0) {
              goatFree = true
              break
            }
        }
        if (b[a] !== 1) continue
        const start = space + threats
        for (let n = 0; n < graph[a].length; n++) {
          const j = graph[a][n]
          if (b[j] < 0) space++
          else if (b[j] === 0 && b[jumps[a][n]] === -1) threats++
        }
        center += 4 - Math.abs((a % 5) - 2) - Math.abs(Math.floor(a / 5) - 2)
        if (start === space + threats) stuck++
      }
      if (who && captures === 4 && threats) return win - 4
      if (who && stuck === 4) return -win
      if (!who && count === 20 && !goatFree) return win
      return (
        captures * 90 +
        space * 1.6 +
        center * 0.45 -
        stuck * 3.5 +
        threats * 4 +
        (threats && who ? jumpBonus : 0)
      )
    }
    let value = who ? -Infinity : Infinity
    function move(a, j, capture) {
      if (a >= 0) b[a] = -1
      b[j] = who
      if (capture >= 0) b[capture] = -1
      const result = search(1 - who, count + (a < 0), captures + (capture >= 0), left - 1, alpha, beta)
      if (capture >= 0) b[capture] = 0
      b[j] = -1
      if (a >= 0) b[a] = who
      if (who) {
        value = Math.max(value, result)
        alpha = Math.max(alpha, value)
      } else {
        value = Math.min(value, result)
        beta = Math.min(beta, value)
      }
      return beta <= alpha
    }
    if (!who && count < 20) {
      for (let k = 0; k < 25; k++) if (b[k] === -1 && move(-1, k, -1)) break
    } else {
      if (who)
        for (let a = 0; a < 25; a++)
          if (b[a] === 1)
            for (let n = 0; n < graph[a].length; n++) {
              const j = graph[a][n],
                t = jumps[a][n]
              if (b[j] === 0 && b[t] === -1 && move(a, t, j)) return value
            }
      for (let a = 0; a < 25; a++)
        if (b[a] === who) for (const j of graph[a]) if (b[j] === -1 && move(a, j, -1)) return value
    }
    if (!Number.isFinite(value)) return who ? -win - 4 * left : win + 4 * left
    return value
  }
  function evaluate(a, k) {
    const capture = seat && a >= 0 && !graph[a].includes(k) ? (a + k) / 2 : -1
    if (a >= 0) b[a] = -1
    b[k] = seat
    if (capture >= 0) b[capture] = -1
    let value =
      side * search(1 - seat, placed + (a < 0), eaten + (capture >= 0), depth - 1, -Infinity, Infinity)
    if (prior.length && a >= 0 && capture < 0 && Math.abs(value) < win) {
      const sig = position(b)
      let repeats = 0,
        turns = 0
      for (const [p, x, y, s] of prior) {
        if (p === seat && ((x === k && y === a) || (x === a && y === k))) turns++
        if (p !== seat && s === sig) repeats++
      }
      value -= Math.min(24, repeats * 12 + turns * 2.5)
    }
    if (capture >= 0) b[capture] = 0
    b[k] = -1
    if (a >= 0) b[a] = seat
    return value
  }
  if (from >= 0 || (!seat && placed < 20))
    return best(legal, (k) => evaluate(from, k), expert ? 0.75 : 2)
  return best(
    legal,
    (a) => {
      let value = -Infinity
      for (let n = 0; n < graph[a].length; n++) {
        const j = graph[a][n],
          k = jumps[a][n]
        if (b[j] === -1) value = Math.max(value, evaluate(a, j))
        else if (seat && b[j] === 0 && b[k] === -1) value = Math.max(value, evaluate(a, k))
      }
      return value
    },
    expert ? 0.75 : 2,
  )
}
