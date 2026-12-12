// Bagh-Chal has an asymmetric objective. A goat cannot rescue the herd
// by making its own last piece immobile, and five captures end the game.
// Search only the published counters, graph, score and previous positions.
import { best, choose, ids, range, position } from './bots-common.js'

// Each side fits in one 25-bit mask. Iterate the set bits instead of
// rescanning every intersection for every hypothetical move.
const boardMask = (1 << 25) - 1
const center = range(25).map((a) => 4 - Math.abs((a % 5) - 2) - Math.abs(Math.floor(a / 5) - 2))
const first = (bits) => 31 - Math.clz32(bits & -bits)
function countBits(bits) {
  let n = 0
  for (; bits; bits &= bits - 1) n++
  return n
}

export function herd(v, { expert, prior }) {
  const seat = v.seat
  // On an untouched board the three-ply heuristic overvalues the centre.
  // Try an edge midpoint instead. No immediate tiger jump is available.
  // See scripts/board-openings.js for the opponent and reply comparisons.
  if (expert && seat === 0 && v.round === 1 && v.reserve?.[0] === 20 && v.actions.length === 21) {
    const middle = ids(v).filter((k) => [2, 10, 14, 22].includes(k))
    if (middle.length === 4) return choose(middle)
  }
  const adjacent = new Int32Array(25),
    middle = new Int32Array(25)
  for (const [a, j] of v.lines) {
    adjacent[a] |= 1 << j
    adjacent[j] |= 1 << a
  }
  // A legal jump needs two consecutive edges along the same direction.
  for (let a = 0; a < 25; a++)
    for (let bits = adjacent[a]; bits; bits &= bits - 1) {
      const j = first(bits),
        k = 2 * j - a
      if (k >= 0 && k < 25 && adjacent[j] & (1 << k)) middle[a] |= 1 << j
    }
  function victims(a, goats, empty) {
    let captures = 0
    for (let bits = middle[a] & goats; bits; bits &= bits - 1) {
      const j = first(bits)
      if (empty & (1 << (2 * j - a))) captures |= 1 << j
    }
    return captures
  }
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
  function search(goats, tigers, who, count, captures, left, alpha, beta) {
    if (captures === 5) return win + 4 * left
    const empty = boardMask ^ (goats | tigers)
    if (!left) {
      let space = 0,
        threats = 0,
        stuck = 0,
        centrality = 0
      for (let bits = tigers; bits; bits &= bits - 1) {
        const a = first(bits)
        const steps = adjacent[a] & empty,
          jumps = victims(a, goats, empty)
        space += countBits(steps)
        threats += countBits(jumps)
        centrality += center[a]
        if (!(steps | jumps)) stuck++
      }
      if (who && captures === 4 && threats) return win - 4
      if (who && stuck === 4) return -win
      if (!who && count === 20) {
        let spots = empty
        while (spots && !(adjacent[first(spots)] & goats)) spots &= spots - 1
        if (!spots) return win
      }
      return (
        captures * 90 +
        space * 1.6 +
        centrality * 0.45 -
        stuck * 3.5 +
        threats * 4 +
        (threats && who ? jumpBonus : 0)
      )
    }
    // Alpha-beta in the tiger's perspective. Evaluate captures first.
    let value = who ? -Infinity : Infinity
    if (!who && count < 20) {
      for (let bits = empty; bits; bits &= bits - 1) {
        const score = search(
          goats | (bits & -bits),
          tigers,
          1,
          count + 1,
          captures,
          left - 1,
          alpha,
          beta,
        )
        value = Math.min(value, score)
        beta = Math.min(beta, value)
        if (beta <= alpha) return value
      }
    } else {
      if (who)
        for (let bits = tigers; bits; bits &= bits - 1) {
          const a = first(bits)
          for (let q = victims(a, goats, empty); q; q &= q - 1) {
            const target = 2 * first(q) - a
            const score = search(
              goats ^ (q & -q),
              tigers ^ (1 << a) ^ (1 << target),
              0,
              count,
              captures + 1,
              left - 1,
              alpha,
              beta,
            )
            value = Math.max(value, score)
            alpha = Math.max(alpha, value)
            if (beta <= alpha) return value
          }
        }
      for (let bits = who ? tigers : goats; bits; bits &= bits - 1) {
        for (let q = adjacent[first(bits)] & empty; q; q &= q - 1) {
          const delta = (bits & -bits) | (q & -q)
          if (who) {
            value = Math.max(
              value,
              search(goats, tigers ^ delta, 0, count, captures, left - 1, alpha, beta),
            )
            alpha = Math.max(alpha, value)
          } else {
            value = Math.min(
              value,
              search(goats ^ delta, tigers, 1, count, captures, left - 1, alpha, beta),
            )
            beta = Math.min(beta, value)
          }
          if (beta <= alpha) return value
        }
      }
    }
    if (!Number.isFinite(value)) return who ? -win - 4 * left : win + 4 * left
    return value
  }
  const g = b.reduce((bits, p, i) => (p === 0 ? bits | (1 << i) : bits), 0)
  const t = b.reduce((bits, p, i) => (p === 1 ? bits | (1 << i) : bits), 0)
  const open = boardMask ^ (g | t)
  function evaluate(a, k) {
    const capture = seat && a >= 0 && !(adjacent[a] & (1 << k)) ? (a + k) / 2 : -1
    const delta = (a >= 0 ? 1 << a : 0) | (1 << k)
    const goats = seat ? (capture >= 0 ? g ^ (1 << capture) : g) : g ^ delta
    const tigers = seat ? t ^ delta : t
    let value =
      side *
      search(
        goats,
        tigers,
        1 - seat,
        placed + (a < 0),
        eaten + (capture >= 0),
        depth - 1,
        -Infinity,
        Infinity,
      )
    if (prior.length && a >= 0 && capture < 0 && Math.abs(value) < win) {
      b[a] = -1
      b[k] = seat
      const sig = position(b)
      b[k] = -1
      b[a] = seat
      let repeats = 0,
        turns = 0
      for (const [p, x, y, s] of prior) {
        if (p === seat && ((x === k && y === a) || (x === a && y === k))) turns++
        if (p !== seat && s === sig) repeats++
      }
      value -= Math.min(24, repeats * 12 + turns * 2.5)
    }
    return value
  }
  if (from >= 0 || (!seat && placed < 20))
    return best(legal, (k) => evaluate(from, k), expert ? 0.75 : 2)
  return best(
    legal,
    (a) => {
      let value = -Infinity
      for (let q = adjacent[a] & open; q; q &= q - 1) value = Math.max(value, evaluate(a, first(q)))
      if (seat)
        for (let q = victims(a, g, open); q; q &= q - 1)
          value = Math.max(value, evaluate(a, 2 * first(q) - a))
      return value
    },
    expert ? 0.75 : 2,
  )
}
